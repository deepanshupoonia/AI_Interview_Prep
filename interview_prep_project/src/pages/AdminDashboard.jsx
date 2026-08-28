import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiUrl, readApiResponse } from '../api';
import { preparationSections } from '../data/prepSections';

const companies = ['Google', 'Arista', 'Amazon', 'Flipkart', 'Apple', 'Meesho', 'Intel', 'Nvidia', 'Salesforce'];
const emptyQuestion = { leetcodeId: '', title: '', difficulty: 'Easy', problemUrl: '', acceptance: '', appearances: [] };
const emptyMaterial = { id: null, title: '', topic: '', subtopic: '', description: '', difficulty: 'Intermediate', sourceUrl: '' };
const authHeaders = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` });

const AdminDashboard = () => {
  const [activeModule, setActiveModule] = useState(preparationSections[0]);
  const [activeSubtopic, setActiveSubtopic] = useState('All');
  const [subjects, setSubjects] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [dsaRows, setDsaRows] = useState([]);
  const [questionForm, setQuestionForm] = useState(emptyQuestion);
  const [materialForm, setMaterialForm] = useState(emptyMaterial);
  const [materialFile, setMaterialFile] = useState(null);
  const [editingQuestionId, setEditingQuestionId] = useState(null);
  const [showEditor, setShowEditor] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const request = async (path, options = {}) => {
    const response = await fetch(apiUrl(path), { ...options, headers: { ...authHeaders(), ...options.headers } });
    const data = await readApiResponse(response);
    if (!response.ok) throw new Error(data.message || 'Request failed.');
    return data;
  };

  const load = async () => {
    setLoading(true);
    try {
      const [subjectsRes, materialsRes, dsaRes] = await Promise.all([
        request('/api/admin/subjects'), request('/api/admin/materials'), request('/api/admin/dsa/questions')
      ]);
      setSubjects(subjectsRes.subjects || []);
      setMaterials(materialsRes.materials || []);
      setDsaRows(dsaRes.questions || []);
    } catch (loadError) {
      setError(loadError.message);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);
  useEffect(() => { setActiveSubtopic('All'); setShowEditor(false); setEditingQuestionId(null); setMaterialForm(emptyMaterial); setQuestionForm(emptyQuestion); }, [activeModule]);

  const subject = subjects.find((item) => item.slug === activeModule.slug);
  const moduleMaterials = materials.filter((item) => item.subject_slug === activeModule.slug);
  const subtopics = useMemo(() => [...new Set([...activeModule.subsections, ...moduleMaterials.map((item) => item.subtopic || item.topic)])], [activeModule, moduleMaterials]);
  const visibleMaterials = moduleMaterials.filter((item) => activeSubtopic === 'All' || (item.subtopic || item.topic) === activeSubtopic);
  const questionsById = useMemo(() => {
    const grouped = new Map();
    dsaRows.forEach((row) => {
      const item = grouped.get(row.leetcode_id) || { ...row, appearances: [] };
      item.appearances.push({ company: row.company, frequency: row.frequency, priorityOrder: row.priority_order });
      grouped.set(row.leetcode_id, item);
    });
    return [...grouped.values()];
  }, [dsaRows]);
  const visibleQuestions = questionsById.filter((item) => activeSubtopic === 'All' || item.appearances.some((appearance) => appearance.company === activeSubtopic));

  const toggleCompany = (company) => setQuestionForm((current) => ({
    ...current,
    appearances: current.appearances.some((item) => item.company === company)
      ? current.appearances.filter((item) => item.company !== company)
      : [...current.appearances, { company, frequency: 0, priorityOrder: current.appearances.length + 1 }]
  }));
  const updateAppearance = (company, key, value) => setQuestionForm((current) => ({ ...current, appearances: current.appearances.map((item) => item.company === company ? { ...item, [key]: value } : item) }));

  const openQuestionEditor = (question = null) => {
    setEditingQuestionId(question?.leetcode_id || null);
    setQuestionForm(question ? { leetcodeId: question.leetcode_id, title: question.title, difficulty: question.difficulty, problemUrl: question.problem_url, acceptance: question.acceptance || '', appearances: question.appearances } : {
      ...emptyQuestion,
      appearances: activeSubtopic !== 'All' ? [{ company: activeSubtopic, frequency: 0, priorityOrder: 1 }] : []
    });
    setShowEditor(true);
  };
  const saveQuestion = async (event) => {
    event.preventDefault(); setSaving(true); setError('');
    try {
      await request(editingQuestionId ? `/api/admin/dsa/questions/${editingQuestionId}` : '/api/admin/dsa/questions', { method: editingQuestionId ? 'PUT' : 'POST', body: JSON.stringify(questionForm) });
      setMessage('DSA question saved.'); setShowEditor(false); setQuestionForm(emptyQuestion); await load();
    } catch (saveError) { setError(saveError.message); } finally { setSaving(false); }
  };
  const deleteQuestion = async (id) => {
    if (!window.confirm('Delete this question from every selected company?')) return;
    setSaving(true); setError('');
    try { await request(`/api/admin/dsa/questions/${id}`, { method: 'DELETE' }); setMessage('DSA question deleted.'); await load(); } catch (deleteError) { setError(deleteError.message); } finally { setSaving(false); }
  };

  const openMaterialEditor = (material = null) => {
    setMaterialFile(null);
    setMaterialForm(material ? { id: material.id, title: material.title, topic: material.topic || '', subtopic: material.subtopic || '', description: material.description || '', difficulty: material.difficulty || 'Intermediate', sourceUrl: material.source_url || '' } : {
      ...emptyMaterial, topic: activeSubtopic === 'All' ? '' : activeSubtopic, subtopic: activeSubtopic === 'All' ? '' : activeSubtopic
    });
    setShowEditor(true);
  };
  const saveMaterial = async (event) => {
    event.preventDefault(); setSaving(true); setError('');
    try {
      let upload = null;
      if (materialFile) {
        if (!materialFile.name.toLowerCase().endsWith('.pdf') || materialFile.size > 7 * 1024 * 1024) throw new Error('Upload a PDF smaller than 7 MB.');
        const dataBase64 = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(materialFile); });
        upload = await request('/api/admin/materials/upload', { method: 'POST', body: JSON.stringify({ fileName: materialFile.name, dataBase64 }) });
      }
      if (!upload && !materialForm.sourceUrl.trim()) throw new Error('Provide a Google Drive/PDF link or upload a PDF.');
      if (!subject?.id) throw new Error(`No database subject is configured for ${activeModule.title}.`);
      const payload = { subjectId: subject?.id, title: materialForm.title, topic: materialForm.topic || 'General', subtopic: materialForm.subtopic || materialForm.topic || 'General', description: materialForm.description, materialType: 'pdf', difficulty: materialForm.difficulty, visibility: 'public', sourceUrl: upload?.sourceUrl || materialForm.sourceUrl, storageKey: upload?.storageKey || '', mimeType: upload?.mimeType || '' };
      await request(materialForm.id ? `/api/admin/materials/${materialForm.id}` : '/api/admin/materials', { method: materialForm.id ? 'PUT' : 'POST', body: JSON.stringify(payload) });
      setMessage('Material saved.'); setShowEditor(false); setMaterialFile(null); await load();
    } catch (saveError) { setError(saveError.message); } finally { setSaving(false); }
  };
  const deleteMaterial = async (id) => {
    if (!window.confirm('Delete this material?')) return;
    setSaving(true); try { await request(`/api/admin/materials/${id}`, { method: 'DELETE' }); setMessage('Material deleted.'); await load(); } catch (deleteError) { setError(deleteError.message); } finally { setSaving(false); }
  };
  const previewMaterial = async (material) => {
    if (material.source_url) {
      window.open(material.source_url, '_blank', 'noopener,noreferrer');
      return;
    }
    const previewWindow = window.open('', '_blank');
    try {
      const data = await request(`/api/materials/file?key=${encodeURIComponent(material.storage_key)}`);
      if (!data.signedUrl) throw new Error('Unable to create a preview link.');
      if (previewWindow) previewWindow.location.replace(data.signedUrl);
      else window.location.assign(data.signedUrl);
    } catch (previewError) {
      previewWindow?.close();
      setError(previewError.message || 'Unable to preview material.');
    }
  };

  if (loading) return <div className="loading-state">Loading admin modules...</div>;
  const dsa = activeModule.id === 'DSA';
  return <div className="section-page admin-module-page">
    <Link className="back-link" to="/dashboard">Back to Dashboard</Link>
    <header className="section-page-hero"><div><p className="eyebrow">Admin module manager</p><h1>Manage study content</h1><p>Same module structure students use, with controls placed exactly where content appears.</p></div><div className="progress-summary"><span>{activeModule.title}</span><p>{dsa ? `${questionsById.length} questions` : `${moduleMaterials.length} materials`}</p></div></header>
    {error && <div className="error-text">{error}</div>}{message && <div className="success-text">{message}</div>}
    <div className="admin-module-grid">{preparationSections.map((module) => <button className={activeModule.id === module.id ? 'company-progress-card active' : 'company-progress-card'} type="button" key={module.id} onClick={() => setActiveModule(module)}><span className="prep-meta">{module.meta}</span><strong>{module.title}</strong><p>{module.description}</p></button>)}</div>
    <section className="dsa-control-panel"><div><h2>{activeModule.contentTitle}</h2><p>{dsa ? 'Choose a company, then manage its question list.' : 'Choose a subtopic, then manage the material students see there.'}</p></div><button className="btn" type="button" onClick={() => dsa ? openQuestionEditor() : openMaterialEditor()}>Add {dsa ? 'question' : 'material'}</button></section>
    <div className="topic-tabs">{['All', ...subtopics].map((item) => <button className={activeSubtopic === item ? 'topic-tab active' : 'topic-tab'} type="button" key={item} onClick={() => setActiveSubtopic(item)}>{item}</button>)}</div>
    {showEditor && <section className="admin-inline-editor"><div className="company-question-heading"><div><span className="prep-meta">{editingQuestionId || materialForm.id ? 'Edit' : 'Add new'}</span><h2>{dsa ? 'DSA question' : 'Study material'}</h2></div><button className="btn btn-secondary" type="button" onClick={() => setShowEditor(false)}>Close</button></div>
      {dsa ? <form className="admin-form" onSubmit={saveQuestion}><label>LeetCode ID<input type="number" value={questionForm.leetcodeId} onChange={(e) => setQuestionForm({ ...questionForm, leetcodeId: e.target.value })} required disabled={Boolean(editingQuestionId)} /></label><label>Question title<input value={questionForm.title} onChange={(e) => setQuestionForm({ ...questionForm, title: e.target.value })} required /></label><label>Difficulty<select value={questionForm.difficulty} onChange={(e) => setQuestionForm({ ...questionForm, difficulty: e.target.value })}><option>Easy</option><option>Medium</option><option>Hard</option></select></label><label>LeetCode link<input type="url" value={questionForm.problemUrl} onChange={(e) => setQuestionForm({ ...questionForm, problemUrl: e.target.value })} required /></label><div className="admin-company-picker">{companies.map((company) => <div key={company}><label><input type="checkbox" checked={questionForm.appearances.some((item) => item.company === company)} onChange={() => toggleCompany(company)} /> {company}</label>{questionForm.appearances.some((item) => item.company === company) && <div className="admin-appearance-fields"><input type="number" min="0" placeholder="Expected frequency" value={questionForm.appearances.find((item) => item.company === company)?.frequency ?? ''} onChange={(e) => updateAppearance(company, 'frequency', e.target.value)} /><input type="number" min="1" placeholder="Order" value={questionForm.appearances.find((item) => item.company === company)?.priorityOrder ?? ''} onChange={(e) => updateAppearance(company, 'priorityOrder', e.target.value)} /></div>}</div>)}</div><button className="btn" disabled={saving}>Save question</button></form> : <form className="admin-form" onSubmit={saveMaterial}><label>Title<input value={materialForm.title} onChange={(e) => setMaterialForm({ ...materialForm, title: e.target.value })} required /></label><label>Topic<input value={materialForm.topic} onChange={(e) => setMaterialForm({ ...materialForm, topic: e.target.value })} required /></label><label>Subtopic<input value={materialForm.subtopic} onChange={(e) => setMaterialForm({ ...materialForm, subtopic: e.target.value })} required /></label><label>Google Drive or PDF link<input type="url" value={materialForm.sourceUrl} disabled={Boolean(materialFile)} onChange={(e) => setMaterialForm({ ...materialForm, sourceUrl: e.target.value })} /></label><label>Or upload PDF<input type="file" accept="application/pdf,.pdf" onChange={(e) => setMaterialFile(e.target.files?.[0] || null)} /></label><label>Description<textarea rows="3" value={materialForm.description} onChange={(e) => setMaterialForm({ ...materialForm, description: e.target.value })} /></label><button className="btn" disabled={saving}>Save material</button></form>}</section>}
    <div className="content-list">{dsa ? visibleQuestions.map((item) => <article className="content-card" key={item.leetcode_id}><div className="content-card-main"><span className="company-pill">LeetCode #{item.leetcode_id}</span><h3>{item.title}</h3><div className="content-tags"><span>{item.difficulty}</span>{item.appearances.map((appearance) => <span key={appearance.company}>{appearance.company} · expected {appearance.frequency || 0}</span>)}</div></div><a className="content-link" href={item.problem_url} target="_blank" rel="noreferrer">Open</a><div className="admin-row-actions"><button className="btn btn-secondary" onClick={() => openQuestionEditor(item)}>Edit</button><button className="btn btn-danger" onClick={() => deleteQuestion(item.leetcode_id)}>Delete</button></div></article>) : visibleMaterials.map((item) => <article className="content-card" key={item.id}><div className="content-card-main"><span className="company-pill">{item.subtopic || item.topic}</span><h3>{item.title}</h3><div className="content-tags"><span>{item.difficulty}</span></div></div>{(item.source_url || item.storage_key) && <a className="content-link" href={href(item.source_url || item.storage_key)} target="_blank" rel="noreferrer">Preview material</a>}<div className="admin-row-actions"><button className="btn btn-secondary" onClick={() => openMaterialEditor(item)}>Edit</button><button className="btn btn-danger" onClick={() => deleteMaterial(item.id)}>Delete</button></div></article>)}</div>
  </div>;
};
export default AdminDashboard;
