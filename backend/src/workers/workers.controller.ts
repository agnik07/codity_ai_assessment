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
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { WorkersService } from './workers.service';
import { RegisterWorkerDto, HeartbeatDto } from './dto/worker.dto';

@ApiTags('workers')
@Controller('workers')
export class WorkersController {
  constructor(private readonly workersService: WorkersService) {}

  @Post('register')
  @ApiOperation({ summary: 'Register a worker (internal API)' })
  register(@Body() dto: RegisterWorkerDto) {
    return this.workersService.register(dto);
  }

  @Post(':id/heartbeat')
  @ApiOperation({ summary: 'Send worker heartbeat (internal API)' })
  heartbeat(@Param('id') id: string, @Body() dto: HeartbeatDto) {
    return this.workersService.heartbeat(id, dto);
  }

  @Post(':id/drain')
  @ApiOperation({ summary: 'Mark worker as draining' })
  drain(@Param('id') id: string) {
    return this.workersService.drain(id);
  }

  @Post(':id/offline')
  @ApiOperation({ summary: 'Mark worker as offline' })
  offline(@Param('id') id: string) {
    return this.workersService.offline(id);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List workers' })
  findAll(@Query() query: PaginationQueryDto) {
    return this.workersService.findAll(query);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get worker by ID' })
  findOne(@Param('id') id: string) {
    return this.workersService.findOne(id);
  }
}
