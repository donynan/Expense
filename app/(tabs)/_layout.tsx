import { Tabs } from 'expo-router';
import { List, Plus } from 'lucide-react-native';
import { ExpenseProvider } from '@/hooks/expenses/useExpenses';
import { ToastProvider } from '@/components/common/ToastProvider';

export default function ExpenseTabsLayout() {
  return (
    <ToastProvider>
      <ExpenseProvider>
        <Tabs
          screenOptions={{
            tabBarActiveTintColor: '#0078d4',
            tabBarInactiveTintColor: '#666',
            tabBarStyle: {
              elevation: 0,
              shadowOpacity: 0,
              borderTopWidth: 1,
              borderTopColor: '#eee',
            },
            headerShown: false,
          }}
        >
          <Tabs.Screen
            name="index"
            options={{
              href: null,
            }}
          />
          <Tabs.Screen
            name="expenses"
            options={{
              title: 'My Expenses',
              tabBarIcon: ({ color, size }) => <List size={size} color={color} />,
            }}
          />
          <Tabs.Screen
            name="create-expense"
            options={{
              title: 'New',
              tabBarIcon: ({ color, size }) => <Plus size={size} color={color} />,
            }}
          />
        </Tabs>
      </ExpenseProvider>
    </ToastProvider>
  );
}