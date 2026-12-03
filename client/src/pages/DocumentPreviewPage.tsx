import { useCallback } from 'react';
import { useLocation, useNavigate, type Location } from 'react-router-dom';
import {
  DocumentPreviewDialog,
  type PreviewableDocument,
} from '@/components/common/DocumentPreviewDialog';

export type { PreviewableDocument };

export interface DocumentPreviewLocationState {
  document?: PreviewableDocument;
  backgroundLocation?: Location;
}

export function DocumentPreviewPage() {
  const location = useLocation();
  const state = (location.state as DocumentPreviewLocationState | null) ?? null;
  const navigate = useNavigate();

  const closePreview = useCallback(() => {
    if (state?.backgroundLocation) {
      navigate(-1);
    } else {
      navigate('/', { replace: true });
    }
  }, [navigate, state?.backgroundLocation]);

  return <DocumentPreviewDialog document={state?.document} onClose={closePreview} />;
}

export default DocumentPreviewPage;
