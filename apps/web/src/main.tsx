/**
 * Blanket Run - Frontend Entry Point
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import { Amplify } from 'aws-amplify';
import {BrowserRouter} from 'react-router-dom';
import App from './App';
import './index.css';

// Configure Amplify
const config = {
  Amplify: {
    // These will be set from environment variables
    API: {
      endpoints: [
        {
          name: 'BlanketRunAPI',
          endpoint: import.meta.env.VITE_API_URL || '',
        },
      ],
    },
    Auth: {
      region: import.meta.env.VITE_AWS_REGION || 'ap-south-1',
      userPoolId: import.meta.env.VITE_USER_POOL_ID || '',
      userPoolWebClientId: import.meta.env.VITE_USER_POOL_CLIENT_ID || '',
    },
  },
};

Amplify.configure(config);

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);