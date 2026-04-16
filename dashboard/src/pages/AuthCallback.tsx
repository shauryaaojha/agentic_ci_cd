import { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function AuthCallback() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const handleCallback = async () => {
      const params = new URLSearchParams(location.search);
      const code = params.get('code');

      if (code) {
        try {
          await login(code);
          navigate('/');
        } catch (error) {
          console.error('Login failed', error);
          navigate('/login?error=auth_failed');
        }
      }
    };

    handleCallback();
  }, [location, login, navigate]);

  return (
    <div className="flex h-screen items-center justify-center bg-gray-900 text-white">
      <div className="text-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent mx-auto mb-4"></div>
        <p className="text-gray-400">Authenticating with GitHub...</p>
      </div>
    </div>
  );
}
