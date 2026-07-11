import {
  IsString,
  IsOptional,
  IsInt,
  Min,
  IsUUID,
  IsEnum,
  IsObject,
  IsDateString,
  IsArray,
  ValidateNested,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { JobType, JobStatus } from '@prisma/client';

export class CreateJobDto {
  @ApiProperty()
  @IsUUID()
  queueId!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  name!: string;

  @ApiProperty({ enum: JobType })
  @IsEnum(JobType)
  type!: JobType;

  @ApiProperty({ type: 'object', additionalProperties: true })
  @IsObject()
  payload!: Record<string, unknown>;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  priority?: number;

  @ApiPropertyOptional({ description: 'Delay in milliseconds for DELAYED jobs' })
  @IsOptional()
  @IsInt()
  @Min(0)
  delayMs?: number;

  @ApiPropertyOptional({ description: 'ISO datetime for SCHEDULED jobs' })
  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @ApiPropertyOptional({ description: 'Cron expression for RECURRING jobs' })
  @IsOptional()
  @IsString()
  cronExpression?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  idempotencyKey?: string;

  @ApiPropertyOptional({ default: 3 })
  @IsOptional()
  @IsInt()
  @Min(0)
  maxRetries?: number;
}

export class CreateBatchJobsDto {
  @ApiProperty()
  @IsUUID()
  queueId!: string;

  @ApiProperty({ type: [CreateJobDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateJobDto)
  jobs!: Omit<CreateJobDto, 'queueId'>[];
}

export class JobFilterDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  queueId?: string;

  @ApiPropertyOptional({ enum: JobStatus })
  @IsOptional()
  @IsEnum(JobStatus)
  status?: JobStatus;

  @ApiPropertyOptional({ enum: JobType })
  @IsOptional()
  @IsEnum(JobType)
  type?: JobType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  batchId?: string;
}
