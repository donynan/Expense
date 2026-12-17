import { Stack } from 'expo-router';

export default function ExpenseStackLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen 
        name="index" 
        options={{ title: 'My Expenses' }}
      />
      <Stack.Screen 
        name="expense-details"
        options={{
          title: 'Expense Details',
          presentation: 'card',
        }}
      />
      <Stack.Screen 
        name="add-expense-line-item"
        options={{
          title: 'Add Line Item',
          presentation: 'modal',
        }}
      />
      <Stack.Screen
        name="manage-expense-categories"
        options={{
          title: 'Manage Categories',
          presentation: 'card',
        }}
      />
    </Stack>
  );
}