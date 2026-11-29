export type Role = 'operator' | 'mentor' | 'admin';

export interface User {
  id: number;
  displayName: string;
  email: string;
  role: Role;
}

export interface CourseCard {
  id: number;
  title: string;
  summary: string;
  percent: number;
}

export interface Project {
  id: number;
  title: string;
  description: string;
  courses: CourseCard[];
}

export interface Course {
  id: number;
  title: string;
  summary: string;
  lessons: { id: number; position: number; title: string }[];
}

export interface Question {
  id: number;
  prompt: string;
  options: string[];
  solved: boolean;
}

export interface Lesson {
  id: number;
  courseId: number;
  title: string;
  content: string;
  aiScenario: string | null;
  questions: Question[];
}

export interface Reward {
  questionPoints: number;
  modulePoints: number;
  totalPoints: number;
}

export interface AttemptResult {
  attemptId: number;
  isCorrect: boolean;
  explanation?: string;
  duplicate: boolean;
  reward: Reward;
  balance: number;
}

export interface MyProgress {
  points: number;
  level: number;
  achievements: { code: string; title: string }[];
  courses: { course_id: number; title: string; percent: number }[];
}

export interface AiFeedback {
  feedback: string;
  errors: string[];
  recommendations: string[];
}

export interface MentorRow {
  user_id: number;
  display_name: string;
  course_title: string;
  percent: number;
  points: number;
  attempts: number;
  last_activity: string | null;
}
