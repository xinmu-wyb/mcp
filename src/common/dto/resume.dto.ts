import {
  IsString,
  IsOptional,
  IsEmail,
  IsDateString,
  IsArray,
  IsNumber,
  IsObject,
} from 'class-validator';

export class ResumeDto {
  @IsString()
  id: string;

  @IsString()
  @IsOptional()
  name?: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  @IsOptional()
  position?: string;

  @IsNumber()
  @IsOptional()
  yearsOfExperience?: number;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  skills?: string[];

  @IsString()
  @IsOptional()
  education?: string;

  @IsString()
  @IsOptional()
  university?: string;

  @IsString()
  @IsOptional()
  major?: string;

  @IsString()
  @IsOptional()
  summary?: string;

  @IsDateString()
  @IsOptional()
  receivedDate?: string;

  @IsString()
  @IsOptional()
  source?: string; // 邮件来源

  @IsString()
  @IsOptional()
  fileName?: string;

  @IsString()
  @IsOptional()
  filePath?: string;

  @IsString()
  @IsOptional()
  rawText?: string; // 原始文本内容

  @IsObject()
  @IsOptional()
  metadata?: Record<string, any>;
}

export class SearchResumeDto {
  @IsString()
  @IsOptional()
  keyword?: string;

  @IsString()
  @IsOptional()
  position?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  skills?: string[];

  @IsNumber()
  @IsOptional()
  minYearsOfExperience?: number;

  @IsNumber()
  @IsOptional()
  maxYearsOfExperience?: number;

  @IsString()
  @IsOptional()
  education?: string;

  @IsString()
  @IsOptional()
  sortBy?: 'relevance' | 'date' | 'experience' | 'name';

  @IsString()
  @IsOptional()
  sortOrder?: 'asc' | 'desc';

  @IsNumber()
  @IsOptional()
  limit?: number;

  @IsNumber()
  @IsOptional()
  offset?: number;
}

export class ResumeSearchResultDto {
  resumes: ResumeDto[];
  total: number;
  limit: number;
  offset: number;
}
