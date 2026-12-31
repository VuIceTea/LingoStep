import {grants} from '../admin-dashboard/dto/permissions.dto.js';
import {ForbiddenException as ScopeDenied} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import {
  validateDocument,
  type DocumentUpload,
} from '../media/dto/document.dto.js';
import { documents, type ContentInput } from './dto/lesson-content.dto.js';
import { isReadyMedia, mediaSelect } from '../media/media-link.js';
import { MediaStorageService } from '../media/media-storage.service.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EnrollmentsService } from '../enrollments/enrollments.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateLessonDto } from './dto/create-lesson.dto.js';
import type { UpdateLessonDto } from './dto/update-lesson.dto.js';

const summary = {
  id: true,
  course_id: true,
  position: true,
  title: true,
  is_required: true,
} satisfies Prisma.LessonSelect;

const adminSummary = {
  ...summary,
  created_at: true,
  updated_at: true,
} satisfies Prisma.LessonSelect;

const detail = {
  ...summary,
  content_md: true,
  media_id: true,
  media: { select: { ...mediaSelect, duration_ms: true } },
  practice_test_id: true,
} satisfies Prisma.LessonSelect;

@Injectable()
export class LessonsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: MediaStorageService,
    private readonly enrollments: EnrollmentsService,
  ) {}

  private withCourseAccess<T>(
    userId: string,
    courseId: string,
    read: (lessons: Prisma.TransactionClient['lesson']) => Promise<T>,
  ) {
    // Check access and read content from the same database snapshot.
    return this.prisma.$transaction(
      async (tx) => {
        if (!(await this.enrollments.hasAccess(userId, courseId, tx))) {
          throw new ForbiddenException('Bạn không có quyền học khóa học này.');
        }
        return read(tx.lesson);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  findAll(userId: string, courseId: string) {
    return this.withCourseAccess(userId, courseId, (lessons) =>
      lessons.findMany({
        where: { course_id: courseId },
        select: summary,
        orderBy: { position: 'asc' },
      }),
    );
  }

  async findAllForAdmin(courseId: string) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: {
        lessions: { select: adminSummary, orderBy: { position: 'asc' } },
      },
    });
    if (!course) throw new NotFoundException('Không tìm thấy khóa học.');
    return course.lessions;
  }

  findOne(userId: string, courseId: string, lessonId: string) {
    return this.withCourseAccess(userId, courseId, (lessons) =>
      this.getLesson(courseId, lessonId, { ...detail, documents }, lessons),
    );
  }

  findOneForAdmin(courseId: string, lessonId: string) {
    return this.getLesson(courseId, lessonId, { ...detail, ...adminSummary });
  }

  async getMediaUrl(userId: string, courseId: string, lessonId: string) {
    const { media } = await this.withCourseAccess(userId, courseId, (lessons) =>
      this.getLesson(
        courseId,
        lessonId,
        { media: { select: { ...mediaSelect, object_key: true } } },
        lessons,
      ),
    );
    if (!media?.object_key || !isReadyMedia(media))
      throw new NotFoundException('Bài học chưa có media sẵn sàng.');
    return this.storage.signReadUrl(media.object_key);
  }

  private async getLesson<T extends Prisma.LessonSelect>(
    courseId: string,
    lessonId: string,
    select: T,
    lessons: Prisma.TransactionClient['lesson'] = this.prisma.lesson,
  ) {
    const lesson = await lessons.findUnique({
      where: { id_course_id: { id: lessonId, course_id: courseId } },
      select,
    });
    if (!lesson)
      throw new NotFoundException('Không tìm thấy bài học trong khóa học này.');
    return lesson;
  }

  private async validateLinks(
    tx: Prisma.TransactionClient,
    examTypeId: string,
    dto: UpdateLessonDto,
  ) {
    if (dto.mediaId) {
      const media = await tx.mediaAsset.findUnique({
        where: { id: dto.mediaId },
        select: mediaSelect,
      });
      if (!media) {
        throw new NotFoundException('Không tìm thấy tệp media.');
      }
      if (!isReadyMedia(media)) {
        throw new ConflictException('Media chưa sẵn sàng hoặc sai định dạng.');
      }
    }

    if (dto.practiceTestId) {
      const test = await tx.test.findUnique({
        where: { id: dto.practiceTestId, archived_at: null },
        select: { exam_type_id: true },
      });
      if (!test) {
        throw new NotFoundException(
          'Không tìm thấy đề luyện tập đang hoạt động.',
        );
      }
      if (test.exam_type_id !== examTypeId) {
        throw new ConflictException(
          'Đề luyện tập và khóa học phải cùng loại kỳ thi.',
        );
      }
    }
  }

  private optionalLessonFields(dto: UpdateLessonDto) {
    return {
      media_id: dto.mediaId,
      practice_test_id: dto.practiceTestId,
      is_required: dto.isRequired,
    };
  }

  create(courseId: string, dto: CreateLessonDto) {
    return this.writeCourse(courseId, async (tx, examTypeId) => {
      await this.validateLinks(tx, examTypeId, dto);
      return tx.lesson.create({
        data: {
          course_id: courseId,
          position: dto.position,
          title: dto.title,
          content_md: dto.contentMd,
          ...this.optionalLessonFields(dto),
        },
        select: { ...detail, ...adminSummary },
      });
    });
  }

  update(courseId: string, lessonId: string, dto: UpdateLessonDto) {
    return this.writeCourse(courseId, async (tx, examTypeId) => {
      await this.validateLinks(tx, examTypeId, dto);
      return tx.lesson.update({
        where: { id_course_id: { id: lessonId, course_id: courseId } },
        data: {
          title: dto.title,
          content_md: dto.contentMd,
          ...this.optionalLessonFields(dto),
          updated_at: new Date(),
        },
        select: { ...detail, ...adminSummary },
      });
    });
  }

  reorder(courseId: string, lessonIds: string[]) {
    return this.writeCourse(courseId, async (tx) => {
      const rows = await tx.lesson.findMany({
        where: { course_id: courseId },
        select: adminSummary,
        orderBy: { position: 'asc' },
      });
      const positions = new Map(rows.map((row) => [row.id, row.position]));
      if (
        rows.length !== lessonIds.length ||
        lessonIds.some((id) => !positions.has(id))
      ) {
        throw new BadRequestException(
          'Danh sách phải chứa đầy đủ bài học của khóa học này.',
        );
      }
      const moves = lessonIds
        .map((id, index) => ({ id, position: index + 1 }))
        .filter((move) => positions.get(move.id) !== move.position);
      if (!moves.length) return rows;
      // Free occupied slots before swapping positions under the unique course/position index.
      await tx.lesson.updateMany({
        where: {
          course_id: courseId,
          id: { in: moves.map((move) => move.id) },
        },
        data: { position: { multiply: -1 } },
      });
      const updated_at = new Date();
      for (const { id, position } of moves) {
        await tx.lesson.update({
          where: { id_course_id: { id, course_id: courseId } },
          data: { position, updated_at },
          select: { id: true },
        });
      }
      return tx.lesson.findMany({
        where: { course_id: courseId },
        select: adminSummary,
        orderBy: { position: 'asc' },
      });
    });
  }

  async content(courseId: string) {
    const c = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: {
        title: true,
        cover: true,
        status: true,
        _count: { select: { enrollments: true } },
        lessions: {
          orderBy: { position: 'asc' },
          select: { ...adminSummary, ...detail, documents },
        },
      },
    });
    if (!c) throw new NotFoundException();
    return c;
  }

  async preview(course: string, id: string) {
    const { media } = await this.getLesson(course, id, {
      media: { select: { ...mediaSelect, object_key: true } },
    });
    if (!media?.object_key || !isReadyMedia(media))
      throw new NotFoundException();
    return this.storage.signReadUrl(media.object_key);
  }

  async downloadDocument(
    course: string,
    id: string,
    doc: string,
    student?: string,
  ) {
    const read = (lessons: Prisma.TransactionClient['lesson']) =>
      this.getLesson(
        course,
        id,
        {
          documents: {
            where: { id: doc },
            select: { name: true, object_key: true },
          },
        },
        lessons,
      );
    const row = student
      ? await this.withCourseAccess(student, course, read)
      : await read(this.prisma.lesson);
    const file = row.documents[0];
    if (!file) throw new NotFoundException();
    return {
      name: file.name,
      stream: await this.storage.readPrivate(file.object_key),
    };
  }

  private async cleanup(keys: string[]) {
    for (const k of keys)
      try {
        await this.storage.deleteObject(k);
      } catch {
        Logger.warn('Chưa dọn được tài liệu ' + k);
      }
  }

  private async renumber(
    tx: Prisma.TransactionClient,
    course_id: string,
    ids: string[],
  ) {
    const rows = await tx.lesson.findMany({
      where: { course_id },
      select: { id: true, position: true },
    });
    const moves = rows.filter((r) => ids[r.position - 1] !== r.id);
    if (!moves.length) return;
    await tx.lesson.updateMany({
      where: { course_id, id: { in: moves.map((r) => r.id) } },
      data: { position: { multiply: -1 } },
    });
    const positions = new Map(ids.map((id, i) => [id, i + 1]));
    for (const r of moves)
      await tx.lesson.update({
        where: { id: r.id },
        data: { position: positions.get(r.id)!, updated_at: new Date() },
      });
  }

  async saveContent(
    course_id: string,
    dto: ContentInput,
    files: DocumentUpload[],
    uploaderId: string,
    scoped=false,
  ) {
    const added: { name: string; size: number; object_key: string }[] = [];

    try {
      for (const file of files) {
        const f = validateDocument(file);
        const key = 'lessons/' + course_id + '/' + randomUUID();
        await this.storage.putObject(key, f.body, 'application/octet-stream');
        added.push({ object_key: key, name: f.name, size: f.body.length });
      }
      const result = await this.writeCourse(course_id, async (tx, exam) => {
        await this.validateLinks(tx, exam, dto);
        const rows = await tx.lesson.findMany({
          where: { course_id },
          orderBy: { position: 'asc' },
          select: { id: true, position: true, updated_at: true,media_id:true },
        });
        const old = rows.find((r) => r.id === dto.id);
        if(scoped){
const assignment=await tx.courseAssignment.findUnique({where:{course_id_teacher_id:{course_id,teacher_id:uploaderId}}})
const policy=grants((await tx.permissionRevision.findFirst({orderBy:{id:'desc'}}))?.grants).teacher
const needed=['course.read','course.edit']
if(files.length||dto.remove.length||(dto.mediaId!==undefined&&dto.mediaId!==(old?.media_id??null)))needed.push('media.upload')
if(!needed.every(k=>assignment?.rights.includes(k)&&policy.includes(k)))throw new ScopeDenied()
if(dto.mediaId&&dto.mediaId!==old?.media_id&&!await tx.mediaAsset.findFirst({where:{id:dto.mediaId,uploader_id:uploaderId,kind:'video'}}))throw new ScopeDenied()
}
if (dto.id && !old) throw new NotFoundException();
        if (old && old.updated_at.toISOString() !== dto.updatedAt)
          throw new ConflictException();
        const ids = rows.map((r) => r.id).filter((id) => id !== dto.id);
        if (dto.position > ids.length + 1) throw new ConflictException();
        if (old) {
          const docs = await tx.lessonDocument.findMany({
            where: { lesson_id: old.id },
          });
          const obsolete = docs.filter((d) => dto.remove.includes(d.id));
          if (docs.length - obsolete.length + added.length > 20)
            throw new BadRequestException('Tối đa 20 tài liệu.');

          await tx.lessonDocument.deleteMany({
            where: { lesson_id: old.id, id: { in: dto.remove } },
          });
        }
        const data = {
          title: dto.title,
          content_md: dto.contentMd,
          is_required: dto.isRequired,
          media_id: dto.mediaId,
          updated_at: new Date(),
        };
        const row = old
          ? await tx.lesson.update({
              where: { id: old.id },
              data,
              select: { id: true },
            })
          : await tx.lesson.create({
              data: {
                ...data,
                course_id,
                position: (rows.at(-1)?.position ?? 0) + 1,
              },
              select: { id: true },
            });
        if (added.length) {
          await tx.mediaAsset.createMany({
            data: added.map((d) => ({
              object_key: d.object_key,
              filename: d.name,
              uploader_id: uploaderId,
              kind: 'document',
              mime_type: 'application/octet-stream',
              status: 'ready',
              size_bytes: BigInt(d.size),
            })),
          });
          await tx.lessonDocument.createMany({
            data: added.map((d) => ({ ...d, lesson_id: row.id })),
          });
        }
        ids.splice(dto.position - 1, 0, row.id);
        await this.renumber(tx, course_id, ids);
        return row;
      });

      return result;
    } catch (e) {
      await this.cleanup(added.map((d) => d.object_key));
      throw e;
    }
  }

  async removeContent(course_id: string, id: string) {
    await this.writeCourse(course_id, async (tx) => {
      const lesson = await this.getLesson(
        course_id,
        id,
        {
          course: { select: { status: true } },

          _count: { select: { lessonProgresses: true } },
        },
        tx.lesson,
      );
      const rest = await tx.lesson.findMany({
        where: { course_id, id: { not: id } },
        orderBy: { position: 'asc' },
        select: { id: true },
      });
      if (
        lesson._count.lessonProgresses ||
        (!rest.length && lesson.course.status === 'published')
      )
        throw new ConflictException();
      await tx.lesson.delete({ where: { id } });
      await this.renumber(
        tx,
        course_id,
        rest.map((r) => r.id),
      );
    });

    return { id };
  }

  private async writeCourse<T>(
    courseId: string,
    write: (tx: Prisma.TransactionClient, examTypeId: string) => Promise<T>,
  ) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const course = await tx.course.findUnique({
            where: { id: courseId },
            select: { exam_type_id: true },
          });
          if (!course) throw new NotFoundException('Không tìm thấy khóa học.');
          return write(tx, course.exam_type_id);
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2025')
          throw new NotFoundException(
            'Không tìm thấy bài học trong khóa học này.',
          );
        if (error.code === 'P2002') {
          throw new ConflictException(
            'Vị trí bài học đã tồn tại trong khóa học này.',
          );
        }
        if (error.code === 'P2003' || error.code === 'P2034') {
          throw new ConflictException(
            'Dữ liệu liên quan vừa thay đổi. Vui lòng thử lại.',
          );
        }
      }
      throw error;
    }
  }
}
