import {
  Controller,
  Get,
  Post,
  Patch,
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
import { QueuesService } from './queues.service';
import { CreateQueueDto, UpdateQueueDto, QueueFilterDto } from './dto/queue.dto';

@ApiTags('queues')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('queues')
export class QueuesController {
  constructor(private readonly queuesService: QueuesService) {}

  @Post()
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Create a queue' })
  create(
    @CurrentUser('organizationId') orgId: string,
    @Body() dto: CreateQueueDto,
  ) {
    return this.queuesService.create(orgId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List queues' })
  findAll(
    @CurrentUser('organizationId') orgId: string,
    @Query() query: PaginationQueryDto,
    @Query() filters: QueueFilterDto,
  ) {
    return this.queuesService.findAll(orgId, query, filters);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get queue by ID' })
  findOne(
    @Param('id') id: string,
    @CurrentUser('organizationId') orgId: string,
  ) {
    return this.queuesService.findOne(id, orgId);
  }

  @Get(':id/statistics')
  @ApiOperation({ summary: 'Get queue statistics' })
  statistics(
    @Param('id') id: string,
    @CurrentUser('organizationId') orgId: string,
  ) {
    return this.queuesService.getStatistics(id, orgId);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Update queue' })
  update(
    @Param('id') id: string,
    @CurrentUser('organizationId') orgId: string,
    @Body() dto: UpdateQueueDto,
  ) {
    return this.queuesService.update(id, orgId, dto);
  }

  @Post(':id/pause')
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Pause queue' })
  pause(
    @Param('id') id: string,
    @CurrentUser('organizationId') orgId: string,
  ) {
    return this.queuesService.pause(id, orgId);
  }

  @Post(':id/resume')
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Resume queue' })
  resume(
    @Param('id') id: string,
    @CurrentUser('organizationId') orgId: string,
  ) {
    return this.queuesService.resume(id, orgId);
  }
}
