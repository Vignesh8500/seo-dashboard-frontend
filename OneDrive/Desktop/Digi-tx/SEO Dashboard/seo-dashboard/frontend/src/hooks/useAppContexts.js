import { useContext } from 'react';
import { AuthContext, ToastContext } from '../contexts';

export const useAuth = () => useContext(AuthContext);
export const useToast = () => useContext(ToastContext);
