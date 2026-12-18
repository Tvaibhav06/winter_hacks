/**
 * Blanket Run - Sign In / Sign Up Page
 * Cognito email/password authentication flow.
 */

import React from 'react';
import {
  Authenticator,
  useAuthenticator,
  Amplify,
  Components,
} from '@aws-amplify/ui-react';
import { useNavigate } from 'react-router-dom';
import '@aws-amplify/ui-react/styles';

// Custom welcome page
function Welcome() {
  const navigate = useNavigate();
  const { user } = useAuthenticator();

  React.useEffect(() => {
    // After sign-in, redirect to home
    navigate('/home', { replace: true });
  }, [user, navigate]);

  if (!user) {
    return null;
  }

  return null;
}

// Custom sign up configuration
const signUpConfig = {
  header: <h1 className="text-2xl font-bold mb-4">Create your Blanket Run account</h1>,
  hideDefault: true,
  signUpFields: [
    {
      name: 'email',
      placeholder: 'Email address',
      isRequired: true,
      order: 1,
    },
    {
      name: 'name',
      placeholder: 'Full name',
      isRequired: true,
      order: 2,
    },
  ],
  signUpMethod: 'DEFAULT',
  primaryText: '',
  secondaryText: '',
};

export default function SignInPage() {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <Authenticator
          socialProviders={[]} // No social providers for MVP
          signUpConfig={signUpConfig}
          hideDefault={true}
        >
          <Welcome />
        </Authenticator>
      </div>
    </div>
  );
}