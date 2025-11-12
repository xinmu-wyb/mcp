export interface IResume {
  id: string;
  name?: string;
  email?: string;
  phone?: string;
  position?: string;
  yearsOfExperience?: number;
  skills?: string[];
  education?: string; // 学历：本科、硕士、博士等
  university?: string; // 毕业院校
  major?: string; // 专业
  summary?: string;
  receivedDate?: Date;
  source?: string;
  fileName?: string;
  filePath?: string;
  rawText?: string;
  metadata?: Record<string, any>;
  score?: number; // 搜索相关性评分
}

export interface ISearchCriteria {
  keyword?: string;
  position?: string;
  skills?: string[];
  minYearsOfExperience?: number;
  maxYearsOfExperience?: number;
  education?: string;
  sortBy?: 'relevance' | 'date' | 'experience' | 'name';
  sortOrder?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}

export interface ISearchResult {
  resumes: IResume[];
  total: number;
  limit: number;
  offset: number;
}

export interface IEmailAttachment {
  filename: string;
  contentType: string;
  size: number;
  content: Buffer;
}

export interface IEmailMessage {
  uid: number;
  subject: string;
  from: string;
  date: Date;
  attachments?: IEmailAttachment[];
  body?: string;
}
