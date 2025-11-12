import { Injectable } from '@nestjs/common';
import { IResume, ISearchCriteria, ISearchResult } from '../common/interfaces/resume.interface';
import { CustomLoggerService } from '../common/logger/logger.service';

interface ScoredResume extends IResume {
  score: number;
}

@Injectable()
export class SearchService {
  // 搜索权重配置
  private readonly weights = {
    keyword: 0.3, // 关键词匹配权重
    position: 0.25, // 职位匹配权重
    skills: 0.2, // 技能匹配权重
    experience: 0.15, // 经验匹配权重
    education: 0.1, // 教育背景权重
  };

  constructor(private logger: CustomLoggerService) {}

  async search(resumes: IResume[], criteria: ISearchCriteria): Promise<ISearchResult> {
    try {
      // 计算每个简历的评分
      const scoredResumes: ScoredResume[] = resumes.map((resume) => ({
        ...resume,
        score: this.calculateScore(resume, criteria),
      }));

      // 过滤掉评分为0的简历
      const filteredResumes = scoredResumes.filter((resume) => resume.score > 0);

      // 排序
      const sortedResumes = this.sortResumes(filteredResumes, criteria);

      // 分页
      const limit = criteria.limit || 50;
      const offset = criteria.offset || 0;
      const paginatedResumes = sortedResumes.slice(offset, offset + limit);

      return {
        resumes: paginatedResumes,
        total: sortedResumes.length,
        limit,
        offset,
      };
    } catch (error) {
      this.logger.error(`搜索失败: ${error.message}`, error.stack, 'SearchService');
      throw error;
    }
  }

  private calculateScore(resume: IResume, criteria: ISearchCriteria): number {
    let score = 0;

    // 关键词匹配
    if (criteria.keyword) {
      const keywordScore = this.matchKeyword(resume, criteria.keyword);
      score += keywordScore * this.weights.keyword;
    }

    // 职位匹配
    if (criteria.position) {
      const positionScore = this.matchPosition(resume, criteria.position);
      score += positionScore * this.weights.position;
    }

    // 技能匹配
    if (criteria.skills && criteria.skills.length > 0) {
      const skillsScore = this.matchSkills(resume, criteria.skills);
      score += skillsScore * this.weights.skills;
    }

    // 经验匹配
    if (
      criteria.minYearsOfExperience !== undefined ||
      criteria.maxYearsOfExperience !== undefined
    ) {
      const experienceScore = this.matchExperience(
        resume,
        criteria.minYearsOfExperience,
        criteria.maxYearsOfExperience,
      );
      score += experienceScore * this.weights.experience;
    }

    // 教育背景匹配
    if (criteria.education) {
      const educationScore = this.matchEducation(resume, criteria.education);
      score += educationScore * this.weights.education;
    }

    // 如果没有提供任何搜索条件，返回基础分数
    if (
      !criteria.keyword &&
      !criteria.position &&
      !criteria.skills &&
      criteria.minYearsOfExperience === undefined &&
      criteria.maxYearsOfExperience === undefined &&
      !criteria.education
    ) {
      return 0.5; // 默认分数
    }

    return Math.min(score, 1.0); // 确保分数在0-1之间
  }

  private matchKeyword(resume: IResume, keyword: string): number {
    const searchText = [
      resume.name,
      resume.position,
      resume.summary,
      resume.rawText,
      resume.skills?.join(' '),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    const lowerKeyword = keyword.toLowerCase();
    const keywordWords = lowerKeyword.split(/\s+/);

    let matchCount = 0;
    for (const word of keywordWords) {
      if (searchText.includes(word)) {
        matchCount++;
      }
    }

    return keywordWords.length > 0 ? matchCount / keywordWords.length : 0;
  }

  private matchPosition(resume: IResume, position: string): number {
    if (!resume.position) return 0;

    const resumePosition = resume.position.toLowerCase();
    const searchPosition = position.toLowerCase();

    // 完全匹配
    if (resumePosition === searchPosition) return 1.0;

    // 包含匹配
    if (resumePosition.includes(searchPosition) || searchPosition.includes(resumePosition)) {
      return 0.7;
    }

    // 关键词匹配
    const positionKeywords = searchPosition.split(/\s+/);
    let matchCount = 0;
    for (const keyword of positionKeywords) {
      if (resumePosition.includes(keyword)) {
        matchCount++;
      }
    }

    return positionKeywords.length > 0 ? matchCount / positionKeywords.length : 0;
  }

  private matchSkills(resume: IResume, requiredSkills: string[]): number {
    if (!resume.skills || resume.skills.length === 0) return 0;

    const resumeSkills = resume.skills.map((s) => s.toLowerCase());
    const requiredSkillsLower = requiredSkills.map((s) => s.toLowerCase());

    let matchCount = 0;
    for (const skill of requiredSkillsLower) {
      if (resumeSkills.some((rs) => rs.includes(skill) || skill.includes(rs))) {
        matchCount++;
      }
    }

    return requiredSkills.length > 0 ? matchCount / requiredSkills.length : 0;
  }

  private matchExperience(resume: IResume, minYears?: number, maxYears?: number): number {
    if (resume.yearsOfExperience === undefined) return 0.5; // 未知经验给中等分数

    const years = resume.yearsOfExperience;

    // 如果只有最小值要求
    if (minYears !== undefined && maxYears === undefined) {
      return years >= minYears ? 1.0 : Math.max(0, 1 - (minYears - years) / minYears);
    }

    // 如果只有最大值要求
    if (minYears === undefined && maxYears !== undefined) {
      return years <= maxYears ? 1.0 : Math.max(0, 1 - (years - maxYears) / maxYears);
    }

    // 如果都有要求
    if (minYears !== undefined && maxYears !== undefined) {
      if (years >= minYears && years <= maxYears) {
        return 1.0;
      } else if (years < minYears) {
        return Math.max(0, 1 - (minYears - years) / minYears);
      } else {
        return Math.max(0, 1 - (years - maxYears) / maxYears);
      }
    }

    return 0.5;
  }

  private matchEducation(resume: IResume, education: string): number {
    if (!resume.education) return 0;

    const resumeEducation = resume.education.toLowerCase();
    const searchEducation = education.toLowerCase();

    if (resumeEducation.includes(searchEducation) || searchEducation.includes(resumeEducation)) {
      return 1.0;
    }

    return 0;
  }

  private sortResumes(resumes: ScoredResume[], criteria: ISearchCriteria): ScoredResume[] {
    const sortBy = criteria.sortBy || 'relevance';
    const sortOrder = criteria.sortOrder || 'desc';

    const sorted = [...resumes].sort((a, b) => {
      let comparison = 0;

      switch (sortBy) {
        case 'relevance':
          comparison = b.score - a.score;
          break;
        case 'date':
          const dateA = a.receivedDate?.getTime() || 0;
          const dateB = b.receivedDate?.getTime() || 0;
          comparison = dateB - dateA;
          break;
        case 'experience':
          const expA = a.yearsOfExperience || 0;
          const expB = b.yearsOfExperience || 0;
          comparison = expB - expA;
          break;
        case 'name':
          const nameA = a.name || '';
          const nameB = b.name || '';
          comparison = nameA.localeCompare(nameB);
          break;
        default:
          comparison = b.score - a.score;
      }

      // 如果主要排序字段相同，使用相关性分数作为次要排序
      if (comparison === 0 && sortBy !== 'relevance') {
        comparison = b.score - a.score;
      }

      return sortOrder === 'asc' ? -comparison : comparison;
    });

    return sorted;
  }
}
