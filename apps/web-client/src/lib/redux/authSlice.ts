import { createSlice, PayloadAction } from '@reduxjs/toolkit';

interface User {
  id: string;
  email: string;
  name: string;
  username: string | null;
  avatar?: string | null;
  role: 'LEARNER' | 'CREATOR' | 'ADMIN' | 'STUDENT';
}

interface AuthState {
  user: User | null;
  sessionRevision: string | null;
  authGeneration: number;
  isAuthenticated: boolean;
  isLoading: boolean;
}

const initialState: AuthState = {
  user: null,
  sessionRevision: null,
  authGeneration: 0,
  isAuthenticated: false,
  isLoading: true,
};

export const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setUser: (state, action: PayloadAction<{ user: User; sessionRevision: string }>) => {
      if (!state.isAuthenticated || state.user?.id !== action.payload.user.id) {
        state.authGeneration += 1;
      }
      state.user = action.payload.user;
      state.sessionRevision = action.payload.sessionRevision;
      state.isAuthenticated = true;
      state.isLoading = false;
    },
    logout: (state) => {
      state.authGeneration += 1;
      state.user = null;
      state.sessionRevision = null;
      state.isAuthenticated = false;
      state.isLoading = false;
    },
    setLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
  },
});

export const { setUser, logout, setLoading } = authSlice.actions;
export default authSlice.reducer;
