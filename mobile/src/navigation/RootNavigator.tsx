import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { LoadingState } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { MainTabParamList, RootStackParamList } from './types';
import { Colors } from '../theme/colors';
import AuthScreen from '../screens/AuthScreen';
import DashboardScreen from '../screens/DashboardScreen';
import AIAgentScreen from '../screens/AIAgentScreen';
import CareersScreen from '../screens/CareersScreen';
import RoadmapScreen from '../screens/RoadmapScreen';
import OpportunitiesScreen from '../screens/OpportunitiesScreen';
import SkillsScreen from '../screens/SkillsScreen';
import SkillGapScreen from '../screens/SkillGapScreen';
import ProfileScreen from '../screens/ProfileScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

const TAB_ICONS: Record<
  keyof MainTabParamList,
  { active: keyof typeof Ionicons.glyphMap; inactive: keyof typeof Ionicons.glyphMap }
> = {
  Dashboard: { active: 'home', inactive: 'home-outline' },
  AIAgent: { active: 'sparkles', inactive: 'sparkles-outline' },
  Careers: { active: 'briefcase', inactive: 'briefcase-outline' },
  Roadmap: { active: 'map', inactive: 'map-outline' },
  Opportunities: { active: 'compass', inactive: 'compass-outline' },
};

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerStyle: { backgroundColor: Colors.navy },
        headerTintColor: Colors.white,
        headerTitleStyle: { fontWeight: '700' },
        tabBarActiveTintColor: Colors.indigo,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarStyle: {
          borderTopColor: Colors.borderLight,
          backgroundColor: Colors.white,
        },
        tabBarIcon: ({ focused, color, size }) => {
          const pair = TAB_ICONS[route.name];
          return (
            <Ionicons
              name={focused ? pair.active : pair.inactive}
              size={size}
              color={color}
            />
          );
        },
      })}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{ title: 'Home', headerTitle: 'CareerPath AI' }}
      />
      <Tab.Screen
        name="AIAgent"
        component={AIAgentScreen}
        options={{ title: 'AI Agent', headerShown: false }}
      />
      <Tab.Screen
        name="Careers"
        component={CareersScreen}
        options={{ title: 'Careers' }}
      />
      <Tab.Screen
        name="Roadmap"
        component={RoadmapScreen}
        options={{ title: 'Roadmap' }}
      />
      <Tab.Screen
        name="Opportunities"
        component={OpportunitiesScreen}
        options={{ title: 'Jobs' }}
      />
    </Tab.Navigator>
  );
}

export default function RootNavigator() {
  const { token, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingState message="Restoring your session..." />;
  }

  return (
    <NavigationContainer>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: Colors.navy },
          headerTintColor: Colors.white,
          headerTitleStyle: { fontWeight: '700' },
        }}
      >
        {token ? (
          <>
            <Stack.Screen
              name="MainTabs"
              component={MainTabs}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="Skills"
              component={SkillsScreen}
              options={{ title: 'My Skills' }}
            />
            <Stack.Screen
              name="SkillGap"
              component={SkillGapScreen}
              options={{ title: 'Skill Gap Analysis' }}
            />
            <Stack.Screen
              name="Profile"
              component={ProfileScreen}
              options={{ title: 'My Profile' }}
            />
          </>
        ) : (
          <Stack.Screen
            name="Auth"
            component={AuthScreen}
            options={{ headerShown: false }}
          />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
