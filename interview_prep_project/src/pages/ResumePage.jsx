import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiUrl, readApiResponse } from '../api';

const emptyParsed = {
  education: [],
  skills: [],
  projects: [],
  experience: [],
  achievements: []
};

const sectionLabels = {
  education: 'Education',
  skills: 'Skills',
  projects: 'Projects',
  experience: 'Experience',
  achievements: 'Achievements'
};

const ResumePage = () => {
  const [resume, setResume] = useState(null);
  const [parsed, setParsed] = useState(emptyParsed);
  const [rawText, setRawText] = useState('');
  const [pendingFile, setPendingFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const viewResume = async () => {
    setError('');
    setPreviewOpen(true);
    setPreviewLoading(true);
    setPreviewUrl('');
    setPreviewError('');

    try {
      const res = await fetch(apiUrl('/api/resume/file'), {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      if (!res.ok) {
        const data = await readApiResponse(res);
        throw new Error(data.message || 'Unable to open resume.');
      }

      const data = await readApiResponse(res);
      if (!data.signedUrl) throw new Error('The resume link could not be created.');
      setPreviewUrl(data.signedUrl);
    } catch (viewError) {
      setPreviewError(viewError.message || 'Unable to load the saved resume file.');
    } finally {
      setPreviewLoading(false);
    }
  };

  useEffect(() => {
    const fetchResume = async () => {
      try {
        const res = await fetch(apiUrl('/api/resume'), {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        });
        const data = await readApiResponse(res);

        if (res.ok && data.resume) {
          setResume(data.resume);
          setParsed({ ...emptyParsed, ...data.resume.parsed });
          setRawText(data.resume.rawText || '');
        }
      } catch {
        setError('Unable to load resume.');
      } finally {
        setLoading(false);
      }
    };

    fetchResume();
  }, []);

  const parseFile = async (file) => {
    setError('');
    setMessage('');
    setParsing(true);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(apiUrl('/api/resume/parse'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`
        },
        body: formData
      });
      const data = await readApiResponse(res);

      if (!res.ok) {
        setError(data.message || 'Unable to parse resume.');
        return;
      }

      const parsedResume = { ...emptyParsed, ...data.parsed };
      const extractedText = data.rawText || '';
      setPendingFile(file);
      setParsed(parsedResume);
      setRawText(extractedText);
      setMessage('Resume parsed. Saving it for resume-based interviews...');
      await saveResume({ file, parsed: parsedResume, rawText: extractedText });
    } catch {
      setError('Unable to parse resume.');
    } finally {
      setParsing(false);
    }
  };

  const updateSection = (section, value) => {
    setParsed((current) => ({
      ...current,
      [section]: value.split('\n').map((item) => item.trim()).filter(Boolean)
    }));
  };

  const saveResume = async (uploadedResume = null) => {
    setSaving(true);
    setError('');
    setMessage('');

    try {
      const file = uploadedResume?.file || pendingFile;
      const parsedData = uploadedResume?.parsed || parsed;
      const text = uploadedResume?.rawText ?? rawText;
      const endpoint = '/api/resume';
      const method = file ? 'POST' : 'PUT';
      const body = file ? new FormData() : JSON.stringify({ rawText: text, parsed: parsedData });
      if (file) {
        body.append('file', file);
        body.append('rawText', text);
        body.append('parsed', JSON.stringify(parsedData));
      }

      const res = await fetch(apiUrl(endpoint), {
        method,
        headers: file
          ? { Authorization: `Bearer ${localStorage.getItem('token')}` }
          : { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
        body
      });
      const data = await readApiResponse(res);

      if (!res.ok) {
        setError(data.message || 'Unable to save resume.');
        return;
      }

      setResume(data.resume);
      setPendingFile(null);
      setMessage('Resume saved and ready for resume-based interviews.');
    } catch {
      setError('Cannot connect to resume server.');
    } finally {
      setSaving(false);
    }
  };

  const deleteResume = async () => {
    setError('');
    setMessage('');

    try {
      const res = await fetch(apiUrl('/api/resume'), {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      const data = await readApiResponse(res);

      if (!res.ok) {
        setError(data.message || 'Unable to delete resume.');
        return;
      }

      setResume(null);
      setParsed(emptyParsed);
      setRawText('');
      setPendingFile(null);
      setMessage('Resume removed.');
    } catch {
      setError('Cannot connect to resume server.');
    }
  };

  if (loading) return <div className="loading-state">Loading resume...</div>;

  return (
    <div className="resume-page">
      <Link className="back-link" to="/dashboard">Back to Dashboard</Link>

      <header className="section-page-hero">
        <div>
          <p className="eyebrow">Resume</p>
          <h1>Resume profile</h1>
          <p>Upload one PDF or DOCX resume, preview it here, and use its saved experience, projects, and skills in resume-based interviews.</p>
        </div>
        <div className="progress-summary">
          <span>{resume ? 'Saved' : 'New'}</span>
          <p>{pendingFile?.name || resume?.fileName || 'No resume uploaded'}</p>
        </div>
      </header>

      {error && <div className="error-text">{error}</div>}
      {message && <div className="success-text">{message}</div>}

      <section className="resume-panel">
        <div className="resume-upload-row">
          <label htmlFor="resume-file">Upload or replace resume</label>
          <input
            id="resume-file"
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) parseFile(file);
            }}
          />
          {parsing && <span>Parsing resume...</span>}
          {resume && <button className="btn btn-secondary" type="button" onClick={viewResume}>View saved resume</button>}
        </div>

        <details className="resume-review-details">
          <summary>Optional: review or correct extracted interview details</summary>
          <p>Nothing below is required. Edit only if the parser missed a skill, project, or experience item.</p>
          <div className="resume-editor-grid">
            {Object.keys(sectionLabels).map((section) => (
              <label className="resume-section-editor" key={section}>
                <span>{sectionLabels[section]}</span>
                <textarea value={(parsed[section] || []).join('\n')} onChange={(event) => updateSection(section, event.target.value)} placeholder={`One ${sectionLabels[section].toLowerCase()} item per line`} rows="7" />
              </label>
            ))}
          </div>
          <label className="resume-raw-text">
            <span>Extracted raw text</span>
            <textarea value={rawText} onChange={(event) => setRawText(event.target.value)} rows="8" />
          </label>
        </details>

        <div className="answer-actions">
          <button className="btn" type="button" onClick={saveResume} disabled={saving}>
            {saving ? 'Saving...' : 'Save Resume'}
          </button>
          {resume && (
            <button className="btn btn-danger" type="button" onClick={deleteResume}>
              Delete Resume
            </button>
          )}
        </div>
      </section>

      {previewOpen && (
        <div className="resume-preview-backdrop" role="presentation" onClick={() => setPreviewOpen(false)}>
          <section
            className="resume-preview-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Saved resume preview"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="resume-preview-header">
              <div>
                <p className="eyebrow">Saved Resume</p>
                <h2>{resume?.fileName || 'Resume preview'}</h2>
              </div>
              <button className="btn btn-secondary" type="button" onClick={() => setPreviewOpen(false)}>Close</button>
            </header>
            {previewLoading ? (
              <div className="loading-state">Loading resume preview...</div>
            ) : (
              <>
                {previewError && <p className="error-text">{previewError} Showing extracted text instead.</p>}
                {resume?.mimeType === 'application/pdf' && previewUrl ? (
                  <iframe className="resume-preview-frame" src={previewUrl} title="Saved PDF resume" />
                ) : (
                  <div className="resume-text-preview">
                    {rawText ? <pre>{rawText}</pre> : <p>No extracted resume text is available to preview.</p>}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default ResumePage;
