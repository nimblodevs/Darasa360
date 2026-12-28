import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { DocumentPreviewPage, type PreviewableDocument } from './DocumentPreviewPage';

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="current-path">{location.pathname}</div>;
}

function renderPreview(
  doc?: PreviewableDocument,
  options: { withBackground?: boolean } = {}
) {
  const entries = options.withBackground
    ? [
        { pathname: '/school-profile' },
        {
          pathname: '/documents/preview',
          state: {
            document: doc,
            backgroundLocation: { pathname: '/school-profile' },
          },
        },
      ]
    : [
        {
          pathname: '/documents/preview',
          state: doc ? { document: doc } : undefined,
        },
      ];

  return render(
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <Routes>
        <Route path="/" element={<LocationProbe />} />
        <Route path="/school-profile" element={<LocationProbe />} />
        <Route path="/documents/preview" element={<DocumentPreviewPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('DocumentPreviewPage', () => {
  it('renders PDF previews and download controls for valid URLs', () => {
    renderPreview({
      label: 'School Registration Certificate',
      originalName: 'riverside-registration.pdf',
      mimeType: 'application/pdf',
      url: 'https://cdn.example.com/docs/riverside-registration.pdf',
    });

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'riverside-registration.pdf' })).toBeInTheDocument();
    expect(screen.getByText('School Registration Certificate')).toBeInTheDocument();

    const frame = screen.getByTitle('Preview of riverside-registration.pdf');
    expect(frame).toHaveAttribute('src', 'https://cdn.example.com/docs/riverside-registration.pdf');

    const downloadLink = screen.getByRole('link', {
      name: 'Download riverside-registration.pdf',
    });
    expect(downloadLink).toHaveAttribute(
      'href',
      'https://cdn.example.com/docs/riverside-registration.pdf'
    );
  });

  it('renders image previews from safe base64 data URLs', () => {
    const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    renderPreview({
      label: 'Fire Safety Certificate',
      fileName: 'fire-safety.png',
      contentType: 'image/png',
      url: dataUrl,
    });

    const image = screen.getByRole('img', { name: 'fire-safety.png' });
    expect(image).toHaveAttribute('src', dataUrl);
  });

  it('rejects unsafe or cross-origin HTTP links with an alert', () => {
    renderPreview({
      label: 'Untrusted File',
      fileName: 'untrusted.pdf',
      url: 'javascript:alert(1)',
    });

    expect(screen.getByRole('alert')).toHaveTextContent(/invalid or has expired/i);
    expect(screen.queryByRole('link', { name: /download/i })).not.toBeInTheDocument();
  });

  it('shows unsupported state for non-previewable file types', () => {
    renderPreview({
      label: 'Fee Structure',
      fileName: 'fees.docx',
      contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      url: 'https://cdn.example.com/fees.docx',
    });

    expect(screen.getByRole('heading', { name: /preview not supported/i })).toBeInTheDocument();
  });

  it('returns to the background route on close or navigates home when opened directly', async () => {
    const user = userEvent.setup();
    const { unmount } = renderPreview(
      {
        label: 'Registration',
        originalName: 'reg.pdf',
        mimeType: 'application/pdf',
        url: 'https://cdn.example.com/reg.pdf',
      },
      { withBackground: true }
    );

    await user.keyboard('{Escape}');
    expect(await screen.findByTestId('current-path')).toHaveTextContent('/school-profile');
    unmount();

    renderPreview(undefined, { withBackground: false });
    expect(screen.getByText(/preview unavailable/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /close document preview/i }));
    expect(await screen.findByTestId('current-path')).toHaveTextContent('/');
  });

  it('supports direct reusable component rendering with file size metadata and image zoom', async () => {
    const user = userEvent.setup();
    const { DocumentPreviewDialog } = await import('@/components/common/DocumentPreviewDialog');
    let closed = false;
    const dataUrl =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    render(
      <DocumentPreviewDialog
        open
        onClose={() => {
          closed = true;
        }}
        document={{
          label: 'MOE Registration Certificate',
          originalName: 'moe-cert.png',
          mimeType: 'image/png',
          size: 204800,
          url: dataUrl,
        }}
      />
    );

    expect(screen.getByText('MOE Registration Certificate · 200 KB')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reset zoom \(100%\)/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(screen.getByRole('button', { name: /Reset zoom \(125%\)/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /close document preview/i }));
    expect(closed).toBe(true);
  });

  it('avoids data: iframe src and target=_blank downloads for uploaded PDFs', () => {
    const createObjectUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:http://localhost:3000/mock-pdf-blob');
    const revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    try {
      const pdfDataUrl = `data:application/pdf;base64,${btoa('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF')}`;
      renderPreview({
        label: 'Registration Certificate',
        originalName: 'registration.pdf',
        mimeType: 'application/pdf',
        url: pdfDataUrl,
      });

      expect(screen.queryByTitle('Preview of registration.pdf')).not.toBeInTheDocument();
      expect(
        screen.getByRole('region', { name: 'PDF preview of registration.pdf' })
      ).toBeInTheDocument();

      const downloadLink = screen.getByRole('link', {
        name: 'Download registration.pdf',
      });
      expect(downloadLink).toHaveAttribute('href', 'blob:http://localhost:3000/mock-pdf-blob');
      expect(downloadLink).toHaveAttribute('download', 'registration.pdf');
      expect(downloadLink).not.toHaveAttribute('target', '_blank');
    } finally {
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
    }
  });

  it('provides an Open in new tab fallback for external HTTPS PDF previews', () => {
    renderPreview({
      label: 'Accreditation Letter',
      originalName: 'accreditation.pdf',
      mimeType: 'application/pdf',
      url: 'https://cdn.example.com/accreditation.pdf',
    });

    const fallbackLink = screen.getByRole('link', { name: /open in new tab/i });
    expect(fallbackLink).toHaveAttribute('href', 'https://cdn.example.com/accreditation.pdf');
    expect(fallbackLink).toHaveAttribute('target', '_blank');
  });
});

