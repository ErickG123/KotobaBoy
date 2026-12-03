/** Narrow cross-feature entry point for creating study cards from explicit reading selections. */
export { StudyService } from './services/study.service';
export type {
  StudyCardInput,
  StudyCardType,
  StudyGrade,
  StudyCardImportItem,
} from './models/study-card.model';
export { parseStudyCardImport } from './utils/study-export.util';
