export interface UserInfo {
  id?: number;
  username: string;
  email?: string;
  name?: string;
  full_name?: string;
}

export interface StudentProfile {
  full_name: string;
  college: string;
  year_of_study: number;
  target_role: string;
  interests: string;
  weekly_availability: number;
}

export interface StudentSkill {
  id: number;
  name: string;
  proficiency: number;
  verification_status: string;
}

export interface CareerRecommendation {
  id?: number;
  career_id?: number;
  career?: string;
  title?: string;
  description?: string;
  match_score?: number;
  personalized_score?: number;
  strong_skills?: Array<string | { name?: string; skill_name?: string }>;
  partial_skills?: Array<string | { name?: string; skill_name?: string }>;
  missing_skills?: Array<string | { name?: string; skill_name?: string }>;
}

export interface RelatedSkillItem {
  skill_id: string;
  skill_name: string;
  category?: string;
  score: number;
  reason?: string;
}

export interface DashboardResponse {
  student: {
    id: number;
    username: string;
    profile: Partial<StudentProfile>;
  };
  statistics: {
    total_skills: number;
    completed_roadmap_steps: number;
    total_roadmap_steps: number;
    roadmap_progress_percentage: number;
    total_feedback: number;
  };
  top_recommendation: CareerRecommendation | null;
  all_recommendations: CareerRecommendation[];
  skill_gap: {
    strong_skills: string[];
    partial_skills: string[];
    missing_skills: string[];
    related_skills_worth_learning?: RelatedSkillItem[];
  };
}

export interface GraphNode {
  id: string;
  name: string;
  type: string;
  category?: string;
}

export interface GraphEdge {
  source: string;
  target: string;
  relation: string;
}

export interface RoadmapResource {
  name: string;
  url: string;
}

export interface RoadmapStepItem {
  step_id: number;
  order_number?: number;
  stage?: string;
  estimated_duration?: string;
  difficulty?: string;
  auto_mastered?: boolean;
  title: string;
  description: string;
  skills?: string[];
  project_task?: string;
  resources?: RoadmapResource[];
  completed: boolean;
  status?: string;
}

export interface RoadmapResponse {
  career: string;
  career_id?: number;
  total_steps?: number;
  completed_steps?: number;
  progress_percentage?: number;
  weekly_hours_allocated?: number;
  ai_guidance?: string;
  related_skills_worth_learning?: RelatedSkillItem[];
  roadmap: RoadmapStepItem[];
}

export interface OpportunityItem {
  id: number;
  title: string;
  company: string;
  location: string;
  type: string;
  salary?: string;
  deadline?: string;
  description?: string;
  skills?: string[];
  matched_skills?: string[];
  missing_skills?: string[];
  match_score?: number;
  application_url?: string;
  is_bookmarked?: boolean;
}

export interface AgentState {
  target_role: string;
  readiness_score: number;
  total_skills_logged: number;
}

export interface AgentActionHistoryItem {
  id: number;
  action_type: string;
  explanation: string;
  policy_name: string;
  reward?: number | null;
  created_at: string;
}
