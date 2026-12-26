import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { StoreProvider } from './shared/contexts/StoreContext';
import AppRoutes from './AppRoutes';
import ToastContainer from './shared/components/ToastContainer';

export default function App() {
  return (
    <BrowserRouter>
      <StoreProvider>
        <AppRoutes />
        <ToastContainer />
      </StoreProvider>
    </BrowserRouter>
  );
}
