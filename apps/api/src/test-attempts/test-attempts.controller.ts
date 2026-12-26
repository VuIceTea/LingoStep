import { retryDashboardSchema, type RetryDashboardQuery } from './dto/retry-dashboard.dto.js';
import { retryProgressQuerySchema, type RetryProgressQuery } from './dto/retry-progress-query.dto.js';
import { retryHistorySchema, type RetryHistoryQuery } from './dto/retry-history.dto.js';
import { retrySessionSchema, type RetrySessionDto } from './dto/retry-session.dto.js';
import { reviewQuerySchema, type ReviewQuery } from './dto/review-query.dto.js';
import {
  autosaveSchema,
  autosaveResponse,
  type AutosaveDto,
} from './dto/autosave.dto.js';
import { answerSchema, savedAnswer, type AnswerDto } from './dto/answer.dto.js';
import {
  Patch,
  Put,
  HttpCode,
  Controller,
  Body,
  Post,
  Get,
  Param,
  Query,
  ParseUUIDPipe,
  Header,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiTags,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiParam,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import {
  startAttemptSchema,
  type StartAttemptDto,
  attemptSummary,
} from './dto/start-attempt.dto.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { TestAttemptsService } from './test-attempts.service.js';

@ApiTags('Test Attempts')
@ApiBearerAuth()
@Roles(Role.STUDENT)
@Controller('test-attempts')
export class TestAttemptsController {
  constructor(private readonly attempts: TestAttemptsService) {}
  @Get('history')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Lịch sử đã nộp và thống kê theo lượt thi của học viên' })
  history(@CurrentUser() user: CurrentAccount) {
    return this.attempts.history(user.id);
  }

  @Post()
  @ApiOperation({
    summary: 'Bắt đầu lượt thi hoặc lấy lại lượt đã tạo với cùng mã yêu cầu',
  })
  @ApiCreatedResponse({ standardSchema: attemptSummary })
  @ApiResponse({ status: 404, description: 'Không tìm thấy đề hoặc phần thi' })
  @ApiResponse({ status: 409, description: 'Xung đột lượt thi' })
  start(
    @CurrentUser() user: CurrentAccount,
    @Body({ schema: startAttemptSchema }) dto: StartAttemptDto,
  ) {
    return this.attempts.start(user.id, dto);
  }

  @Get(':id/content')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Đọc nội dung lượt thi đang làm' })
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({ description: 'Nội dung đề không chứa đáp án đúng.' })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy lượt thi của học viên',
  })
  @ApiResponse({
    status: 409,
    description: 'Lượt thi đã kết thúc hoặc hết giờ',
  })
  content(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.attempts.content(user.id, id);
  }

  @Get(':id/media/:mediaId/url')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Cấp link tạm cho ảnh hoặc audio trong lượt thi' })
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  @ApiParam({ name: 'mediaId', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({
    description: 'URL có thời hạn và expires_in tính bằng giây.',
  })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy lượt thi hoặc media',
  })
  @ApiResponse({
    status: 409,
    description: 'Lượt thi đã kết thúc hoặc hết giờ',
  })
  mediaUrl(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('mediaId', ParseUUIDPipe) mediaId: string,
  ) {
    return this.attempts.mediaUrl(user.id, id, mediaId);
  }

  @Put(':id/answers/:questionId')
  @ApiOperation({ summary: 'Lưu hoặc cập nhật câu trả lời' })
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  @ApiParam({ name: 'questionId', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({ standardSchema: savedAnswer })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy lượt thi hoặc câu hỏi',
  })
  @ApiResponse({
    status: 409,
    description: 'Lượt thi đã kết thúc hoặc hết giờ',
  })
  save(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @Body({ schema: answerSchema }) dto: AnswerDto,
  ) {
    return this.attempts.save(user.id, id, questionId, dto);
  }

  @Patch(':id/answers')
  @ApiOperation({ summary: 'Lưu nhiều câu trả lời theo revision' })
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({ standardSchema: autosaveResponse })
  @ApiResponse({
    status: 409,
    description: 'Phiên bản thay đổi hoặc lượt thi đã kết thúc',
  })
  autosave(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: autosaveSchema }) dto: AutosaveDto,
  ) {
    return this.attempts.autosave(user.id, id, dto);
  }

  @Get(':id/resume')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Khôi phục nội dung và câu trả lời đã lưu' })
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({ description: 'Nội dung lượt thi và câu trả lời đã lưu' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy lượt thi' })
  @ApiResponse({
    status: 409,
    description: 'Lượt thi đã kết thúc hoặc hết giờ',
  })
  resume(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.attempts.resume(user.id, id);
  }

  @Get(':id/time')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Đồng bộ thời gian lượt thi với máy chủ' })
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({
    description:
      'Giờ máy chủ, hạn nộp và thời gian còn lại tính bằng mili giây.',
  })
  @ApiResponse({ status: 404, description: 'Không tìm thấy lượt thi' })
  time(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.attempts.time(user.id, id);
  }

  @Post(':id/submit')
  @ApiOperation({ summary: 'Nộp lượt thi; yêu cầu lặp lại trả kết quả đã nộp' })
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({ description: 'Trạng thái lượt thi đã nộp' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy lượt thi' })
  @ApiResponse({ status: 409, description: 'Trạng thái không cho phép nộp' })
  @HttpCode(200)
  submit(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.attempts.submit(user.id, id);
  }

  @Post(':id/expire')
  @HttpCode(200)
  @ApiOperation({ summary: 'Xác nhận hết giờ theo đồng hồ máy chủ' })
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({ description: 'Trạng thái lượt thi sau kiểm tra thời gian' })
  expire(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.attempts.submit(user.id, id, true);
  }

  @Get(':id/result')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Xem kết quả và điểm từng phần thi' })
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({
    description:
      'Điểm lượt thi và từng phần; điểm cuối có thể null khi chờ chấm.',
  })
  @ApiResponse({ status: 404, description: 'Không tìm thấy lượt thi' })
  @ApiResponse({ status: 409, description: 'Lượt thi chưa nộp' })
  result(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.attempts.result(user.id, id);
  }

  @Get(':id/review')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Xem đáp án và lời giải sau khi chấm xong' })
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({
    description: 'Câu trả lời, đáp án đúng và lời giải của lượt thi.',
  })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy lượt thi của học viên',
  })
  @ApiResponse({ status: 409, description: 'Kết quả chưa chấm xong' })
  review(
    @Query({ schema: reviewQuerySchema }) query: ReviewQuery,
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.attempts.review(user.id, id, query.filter);
  }

  @Get('retries/dashboard')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Tổng quan luyện lại của học viên' })
  retryDashboard(@CurrentUser() user: CurrentAccount, @Query({ schema: retryDashboardSchema }) query: RetryDashboardQuery) {
    return this.attempts.retryDashboard(user.id, query);
  }

  @Get(':id/retries/progress')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Thống kê tiến bộ qua các lượt ôn đã chấm' })
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  retryTrend(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Query({ schema: retryProgressQuerySchema }) query: RetryProgressQuery,
  ) {
    return this.attempts.retryTrend(user.id, id, query.limit);
  }

  @Get(':id/retries')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Lịch sử lượt ôn của lượt thi' })
  retryHistory(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Query({ schema: retryHistorySchema }) query: RetryHistoryQuery,
  ) {
    return this.attempts.retryHistory(user.id, id, query);
  }

  @Put(':id/retry/:retryId/answers/:questionId')
  @ApiOperation({ summary: 'Lưu câu trả lời của lượt ôn' })
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  @ApiParam({ name: 'retryId', schema: { type: 'string', format: 'uuid' } })
  @ApiParam({ name: 'questionId', schema: { type: 'string', format: 'uuid' } })
  saveRetry(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('retryId', ParseUUIDPipe) retryId: string,
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @Body({ schema: answerSchema }) dto: AnswerDto,
  ) {
    return this.attempts.saveRetry(user.id, id, retryId, questionId, dto);
  }

  @Post(':id/retry/:retryId/submit')
  @HttpCode(200)
  @ApiOperation({ summary: 'Nộp và chấm lượt ôn' })
  submitRetry(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('retryId', ParseUUIDPipe) retryId: string,
  ) {
    return this.attempts.submitRetry(user.id, id, retryId);
  }

  @Get(':id/retry/:retryId/result')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Xem kết quả lượt ôn đã nộp' })
  retryResult(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('retryId', ParseUUIDPipe) retryId: string,
  ) {
    return this.attempts.retryResult(user.id, id, retryId);
  }

  @Get(':id/retry/:retryId')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Đọc câu hỏi của lượt ôn' })
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  @ApiParam({ name: 'retryId', schema: { type: 'string', format: 'uuid' } })
  readRetry(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('retryId', ParseUUIDPipe) retryId: string,
  ) {
    return this.attempts.readRetry(user.id, id, retryId);
  }

  @Post(':id/retry')
  @ApiOperation({ summary: 'Tạo lượt ôn câu sai và bỏ trống' })
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  @ApiCreatedResponse({ description: 'Lượt ôn và danh sách ID câu hỏi.' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy lượt thi.' })
  @ApiResponse({ status: 409, description: 'Chưa chấm xong hoặc không có câu cần ôn.' })
  retry(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: retrySessionSchema }) dto: RetrySessionDto,
  ) {
    return this.attempts.retry(user.id, id, dto.clientRequestId);
  }

  @Get(':id/review/summary')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Thống kê câu đúng, sai và bỏ trống theo phần thi' })
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({ description: 'Thống kê toàn bài và từng phần.' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy lượt thi' })
  @ApiResponse({ status: 409, description: 'Kết quả chưa chấm xong' })
  summary(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.attempts.reviewSummary(user.id, id);
  }
}
