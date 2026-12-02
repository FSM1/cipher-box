import { Navigate, Route, Routes } from 'react-router-dom';
import { RequireAuth } from './auth/RequireAuth';
import { SessionEndWatcher } from './auth/SessionEndWatcher';
import { BinPage } from './routes/BinPage';
import { FilesPage } from './routes/FilesPage';
import { InvitePage } from './routes/invite/InvitePage';
import { LoginPage } from './routes/LoginPage';
import { SettingsPage } from './routes/SettingsPage';
import { SharedPage } from './routes/SharedPage';
import { RecipientPathPrototypePage } from './routes/prototype/RecipientPathPrototypePage';
import { ShareDialogPrototypePage } from './routes/prototype/ShareDialogPrototypePage';
import { INVITE_ROUTE } from './sharing/inviteLink';

export function App() {
  return (
    <>
      <SessionEndWatcher />
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route
          path="/files/:nodeId?"
          element={
            <RequireAuth>
              <FilesPage />
            </RequireAuth>
          }
        />
        <Route
          path="/shared"
          element={
            <RequireAuth>
              <SharedPage />
            </RequireAuth>
          }
        />
        <Route
          path="/bin"
          element={
            <RequireAuth>
              <BinPage />
            </RequireAuth>
          }
        />
        <Route
          path="/settings"
          element={
            <RequireAuth>
              <SettingsPage />
            </RequireAuth>
          }
        />
        {/* No `RequireAuth`: a redirect would drop the fragment the link is. */}
        <Route path={INVITE_ROUTE} element={<InvitePage />} />
        {/* PROTOTYPE: throwaway, DEV builds only. */}
        {import.meta.env.DEV && (
          <Route path="/prototype/share-dialog" element={<ShareDialogPrototypePage />} />
        )}
        {import.meta.env.DEV && (
          <Route path="/prototype/recipient-path" element={<RecipientPathPrototypePage />} />
        )}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
