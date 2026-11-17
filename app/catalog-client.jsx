'use client';

import { useEffect } from 'react';

export default function CatalogClient({ markup }) {
  useEffect(() => {
    import('../main.js');
  }, []);

  return <div dangerouslySetInnerHTML={{ __html: markup }} />;
}