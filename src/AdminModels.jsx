import React, { useEffect, useState } from 'react';

const blank = { name: '', description: '', image: '', url: '' };

function encodePreview(file) {
  if (file.size > 4 * 1024 * 1024) throw new Error('A prévia STL pode ter até 4 MB.');
  if (!/\.stl$/i.test(file.name)) throw new Error('Escolha um arquivo .stl.');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ filename: file.name, data: reader.result.split(',')[1] });
    reader.onerror = () => reject(new Error('Não foi possível ler o STL.'));
    reader.readAsDataURL(file);
  });
}

export default function AdminModels({ request, session, act, pending, setNotice }) {
  const [models, setModels] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [editing, setEditing] = useState(null);
  const [upload, setUpload] = useState(false);

  function load() {
    return Promise.all([request('/models'), request('/owner/model-options')]).then(([items, options]) => {
      setModels(items);
      setUpload(options.upload);
    });
  }

  useEffect(() => {
    load().catch(() => setLoadError('Não foi possível carregar o acervo.'));
  }, []);

  function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = Object.fromEntries(new FormData(form));
    void act(async () => {
      const body = { name: input.name, description: input.description, image: input.image, url: input.url };
      if (input.preview?.size) body.preview = await encodePreview(input.preview);
      else if (input.removePreview === 'on') body.removePreview = true;
      const path = editing.id ? '/owner/models/' + editing.id : '/owner/models';
      const saved = await request(path, { method: editing.id ? 'PUT' : 'POST', body, csrf: session.csrf });
      form.reset();
      setEditing(null);
      setModels(previous => previous.some(model => model.id === saved.id)
        ? previous.map(model => model.id === saved.id ? saved : model) : [...previous, saved]);
      setNotice('Modelo publicado na galeria.');
    });
  }

  function remove(model) {
    if (!window.confirm('Remover "' + model.name + '" da galeria?')) return;
    void act(async () => {
      await request('/owner/models/' + model.id, { method: 'DELETE', csrf: session.csrf });
      if (editing?.id === model.id) setEditing(null);
      setModels(previous => previous.filter(entry => entry.id !== model.id));
      setNotice('Modelo removido da galeria.');
    });
  }

  return <>
    <div className="admin-toolbar">
      <h2>Modelos publicados</h2>
      <button className="button primary" disabled={pending || !models} onClick={() => setEditing(blank)}>Novo modelo</button>
    </div>
    <div className="admin-layout">
      <div className="panel admin-list">
        {loadError ? <><p role="alert">{loadError}</p><button className="button" onClick={() => {
          void act(async () => { await load(); setLoadError(''); });
        }}>Tentar novamente</button></> : !models ? <p role="status">Carregando acervo…</p>
          : !models.length ? <p>O acervo está vazio.</p>
            : models.map(model => <div key={model.id}>
              <span>{model.name}{model.geometry && <small>Prévia 3D</small>}</span>
              <div>
                <button className="button" disabled={pending} aria-label={'Editar modelo ' + model.name} onClick={() => setEditing(model)}>Editar</button>
                <button className="button" disabled={pending} aria-label={'Remover modelo ' + model.name} onClick={() => remove(model)}>Remover</button>
              </div>
            </div>)}
      </div>
      {editing && <form key={editing.id ?? 'new'} className="panel admin-form" onSubmit={save}>
        <h2>{editing.id ? 'Editar modelo' : 'Novo modelo'}</h2>
        <label>Título<input name="name" defaultValue={editing.name} maxLength={100} required /></label>
        <label>Descrição<textarea name="description" defaultValue={editing.description} maxLength={800} rows={3} required /></label>
        <label>Miniatura <small>URL HTTPS de uma imagem pública ou nome de arquivo em public/media.</small>
          <input name="image" defaultValue={editing.image} maxLength={2048} />
        </label>
        <label>Link externo <small>Use uma página pública, como Google Drive, MakerWorld ou Printables.</small>
          <input name="url" type="url" defaultValue={editing.url} maxLength={2048} placeholder="https://" required={editing.id !== 'vaso-exemplo'} />
        </label>
        {upload && <label>Prévia STL opcional <small>Até 4 MB e 65 mil triângulos.</small>
          <input name="preview" type="file" accept=".stl" />
        </label>}
        {editing.geometry && <label className="admin-checkbox">
          <input name="removePreview" type="checkbox" /> Remover prévia 3D atual
        </label>}
        <div className="admin-actions">
          <button className="button primary" disabled={pending}>{editing.id ? 'Salvar modelo' : 'Publicar modelo'}</button>
          <button className="button" type="button" disabled={pending} onClick={() => setEditing(null)}>Cancelar</button>
        </div>
      </form>}
    </div>
  </>;
}
