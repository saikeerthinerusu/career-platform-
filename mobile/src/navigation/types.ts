import { NavigatorScreenParams } from '@react-navigation/native';

export type MainTabParamList = {
  Dashboard: undefined;
  AIAgent: undefined;
  Careers: undefined;
  Roadmap: { careerId?: number | string; targetRole?: string } | undefined;
  Opportunities: undefined;
};

export type RootStackParamList = {
  Auth: undefined;
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  Skills: undefined;
  SkillGap: { careerId?: string } | undefined;
  Profile: undefined;
};
