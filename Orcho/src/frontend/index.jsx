import React from 'react';
import ForgeReconciler from '@forge/react';
import { Text, Box } from '@forge/react';

const App = () => {
  return (
    <Box padding="space.400">
      <Text size="large" weight="bold">Orcho Ghost Mode</Text>
    </Box>
  );
};

ForgeReconciler.render(<App />);
