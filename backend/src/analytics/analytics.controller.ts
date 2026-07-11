import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AnalyticsService } from './analytics.service';

@ApiTags('analytics')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('overview')
  @ApiOperation({ summary: 'System overview metrics' })
  overview(@CurrentUser('organizationId') orgId: string) {
    return this.analyticsService.getOverview(orgId);
  }

  @Get('throughput')
  @ApiOperation({ summary: 'Job throughput over time' })
  throughput(
    @CurrentUser('organizationId') orgId: string,
    @Query('hours') hours?: number,
  ) {
    return this.analyticsService.getThroughput(orgId, hours ? Number(hours) : 24);
  }

  @Get('queue-health')
  @ApiOperation({ summary: 'Health status per queue' })
  queueHealth(@CurrentUser('organizationId') orgId: string) {
    return this.analyticsService.getQueueHealth(orgId);
  }
}
