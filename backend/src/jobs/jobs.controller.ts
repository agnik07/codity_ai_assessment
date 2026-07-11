import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { JobsService } from './jobs.service';
import { CreateJobDto, CreateBatchJobsDto, JobFilterDto } from './dto/job.dto';

@ApiTags('jobs')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('jobs')
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Post()
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Create a job' })
  create(
    @CurrentUser('organizationId') orgId: string,
    @Body() dto: CreateJobDto,
  ) {
    return this.jobsService.create(orgId, dto);
  }

  @Post('batch')
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Create batch jobs' })
  createBatch(
    @CurrentUser('organizationId') orgId: string,
    @Body() dto: CreateBatchJobsDto,
  ) {
    return this.jobsService.createBatch(orgId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List jobs' })
  findAll(
    @CurrentUser('organizationId') orgId: string,
    @Query() query: PaginationQueryDto,
    @Query() filters: JobFilterDto,
  ) {
    return this.jobsService.findAll(orgId, query, filters);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get job by ID' })
  findOne(
    @Param('id') id: string,
    @CurrentUser('organizationId') orgId: string,
  ) {
    return this.jobsService.findOne(id, orgId);
  }

  @Post(':id/retry')
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Retry a failed job' })
  retry(
    @Param('id') id: string,
    @CurrentUser('organizationId') orgId: string,
  ) {
    return this.jobsService.retry(id, orgId);
  }

  @Post(':id/cancel')
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Cancel a queued job' })
  cancel(
    @Param('id') id: string,
    @CurrentUser('organizationId') orgId: string,
  ) {
    return this.jobsService.cancel(id, orgId);
  }
}
