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
  ) { }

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
      this.getLesson(courseId, lessonId, detail, lessons),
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
        throw new NotFoundException('Không tìm thấy đề luyện tập đang hoạt động.',);
      }
      if (test.exam_type_id !== examTypeId) {
        throw new ConflictException('Đề luyện tập và khóa học phải cùng loại kỳ thi.',);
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
          throw new NotFoundException('Không tìm thấy bài học trong khóa học này.',);
        if (error.code === 'P2002') {
          throw new ConflictException('Vị trí bài học đã tồn tại trong khóa học này.',);
        }
        if (error.code === 'P2003' || error.code === 'P2034') {
          throw new ConflictException('Dữ liệu liên quan vừa thay đổi. Vui lòng thử lại.',);
        }
      }
      throw error;
    }
  }
}
