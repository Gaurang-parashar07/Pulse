import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';

const Login = lazy(() => import('./pages/Login.jsx'));
const Signup = lazy(() => import('./pages/Signup.jsx'));
const Home = lazy(() => import('./pages/Home.jsx'));
const Liked = lazy(() => import('./pages/Liked.jsx'));
const Playlists = lazy(() => import('./pages/Playlists.jsx'));
const PlaylistDetail = lazy(() => import('./pages/PlaylistDetail.jsx'));
const Me = lazy(() => import('./pages/Me.jsx'));
const UserProfile = lazy(() => import('./pages/UserProfile.jsx'));
const Friends = lazy(() => import('./pages/Friends.jsx'));
const History = lazy(() => import('./pages/History.jsx'));
const Followers = lazy(() => import('./pages/Followers.jsx'));

function RouteFallback() {
  return (
    <div className="tf-route-loader" role="status" aria-label="Loading page">
      <div className="tf-spinner" />
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Home />} />
          <Route path="liked" element={<Liked />} />
          <Route path="playlists" element={<Playlists />} />
          <Route path="playlists/:id" element={<PlaylistDetail />} />
          <Route path="me" element={<Me />} />
          <Route path="users/:userId" element={<UserProfile />} />
          <Route path="friends" element={<Friends />} />
          <Route path="followers" element={<Followers />} />
          <Route path="following" element={<Friends />} />
          <Route path="history" element={<History />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
