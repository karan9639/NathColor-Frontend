import { useState } from 'react';
import { errorMessage, plannerHttp } from '@/services/http/client';

export default function ShadeRecords({ standards = [] }) {
  const [photo, setPhoto] = useState(null);
  async function show(id) {
    if (photo?.id === id) {
      setPhoto(null);
      return;
    }
    setPhoto({ id, loading: true });
    try {
      const { data } = await plannerHttp.get('/requests/attachment', { params: { id } });
      setPhoto((prev) => (prev?.id === id ? { id, url: data.attachment } : prev));
    } catch (e) {
      setPhoto((prev) => (prev?.id === id ? { id, error: errorMessage(e) } : prev));
    }
  }
  return standards.map((r) => (
    <div className="small" key={r.id}>
      <p>{[r.oid, r.reference, r.note].filter(Boolean).join(' · ')}</p>
      {!!r.attached && (
        <button type="button" className="btn outline small" onClick={() => show(r.id)}>
          {photo?.id === r.id ? 'Close' : 'View swatch photo'}
        </button>
      )}
      {photo?.id === r.id &&
        (photo.loading
          ? 'Loading photo…'
          : photo.error || (
              <img
                style={{ maxWidth: '100%', maxHeight: 320 }}
                src={photo.url}
                alt={'Approved swatch for ' + r.oid}
              />
            ))}
    </div>
  ));
}
