import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PreviewScheduleDto } from './review.dto.js';
import { previewIntervals } from './scheduler.js';

@ApiTags('review')
@Controller('review')
export class ReviewController {
  @Post('preview')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Preview next due dates for Again/Hard/Good/Easy (stateless, for button labels)',
  })
  preview(@Body() body: PreviewScheduleDto) {
    return previewIntervals(body);
  }
}
