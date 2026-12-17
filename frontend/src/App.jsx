import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { StoreProvider } from './context/StoreContext';
import AppRoutes from './routes/AppRoutes';
import ToastContainer from './components/ToastContainer';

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
