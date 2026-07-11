import { Controller, Post, Body, Param } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { IsString, IsOptional, IsObject, IsArray, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ExecutionService } from './execution.service';

class ClaimJobDto {
  @ApiProperty()
  @IsUUID()
  workerId!: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  queueIds?: string[];
}

class CompleteJobDto {
  @ApiProperty()
  @IsUUID()
  workerId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  result?: Record<string, unknown>;
}

class FailJobDto {
  @ApiProperty()
  @IsUUID()
  workerId!: string;

  @ApiProperty()
  @IsString()
  errorMessage!: string;
}

@ApiTags('execution')
@Controller('execution')
export class ExecutionController {
  constructor(private readonly executionService: ExecutionService) {}

  @Post('claim')
  @ApiOperation({ summary: 'Atomically claim next job (worker internal API)' })
  claim(@Body() dto: ClaimJobDto) {
    return this.executionService.claimNextJob(dto.workerId, dto.queueIds);
  }

  @Post(':executionId/start')
  @ApiOperation({ summary: 'Mark execution as running' })
  start(
    @Param('executionId') executionId: string,
    @Body('workerId') workerId: string,
  ) {
    return this.executionService.startExecution(executionId, workerId);
  }

  @Post(':executionId/complete')
  @ApiOperation({ summary: 'Mark execution as completed' })
  complete(
    @Param('executionId') executionId: string,
    @Body() dto: CompleteJobDto,
  ) {
    return this.executionService.completeExecution(
      executionId,
      dto.workerId,
      dto.result,
    );
  }

  @Post(':executionId/fail')
  @ApiOperation({ summary: 'Mark execution as failed' })
  fail(
    @Param('executionId') executionId: string,
    @Body() dto: FailJobDto,
  ) {
    return this.executionService.failExecution(
      executionId,
      dto.workerId,
      dto.errorMessage,
    );
  }
}
