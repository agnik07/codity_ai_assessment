import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { LogsService } from './logs.service';

class DeadLetterFilterDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  queueId?: string;
}

@ApiTags('logs')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('logs')
export class LogsController {
  constructor(private readonly logsService: LogsService) {}

  @Get('recent')
  @ApiOperation({ summary: 'List recent job logs for organization' })
  getRecentLogs(
    @CurrentUser('organizationId') orgId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.logsService.getRecentLogs(orgId, query);
  }

  @Get('jobs/:jobId')
  @ApiOperation({ summary: 'Get logs for a job' })
  getJobLogs(
    @Param('jobId') jobId: string,
    @CurrentUser('organizationId') orgId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.logsService.getJobLogs(jobId, orgId, query);
  }

  @Get('dead-letter')
  @ApiOperation({ summary: 'List dead letter queue entries' })
  getDeadLetters(
    @CurrentUser('organizationId') orgId: string,
    @Query() query: PaginationQueryDto,
    @Query() filters: DeadLetterFilterDto,
  ) {
    return this.logsService.getDeadLetterEntries(orgId, query, filters.queueId);
  }
}
