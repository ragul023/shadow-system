import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Check, ChevronRight, CircleHelp, Feather, Library, LoaderCircle, Save, ScrollText, Sparkles, Trash2, Volume2, X } from 'lucide-react';
import { api } from '../services/apiClient.js';

const EMPTY_NOTE = { kind: 'note', title: '', body: '', japaneseText: '', reading: '', romaji: '', meaning: '' };
const STUDY_LEVELS = [
  ['beginner', 'New learner'], ['n5', 'JLPT N5'], ['n4', 'JLPT N4'],
  ['n3', 'JLPT N3'], ['n2', 'JLPT N2'], ['n1', 'JLPT N1'],
];
const MODES = [
  { id: 'lesson', label: 'Learn', icon: BookOpen },
  { id: 'phrase', label: 'Phrase', icon: ScrollText },
  { id: 'quiz', label: 'Challenge', icon: CircleHelp },
];

function splitMora(value = '') {
  const smallKana = new Set(['ゃ', 'ゅ', 'ょ', 'ぁ', 'ぃ', 'ぅ', 'ぇ', 'ぉ', 'ゎ', 'ゕ', 'ゖ', 'ャ', 'ュ', 'ョ', 'ァ', 'ィ', 'ゥ', 'ェ', 'ォ', 'ヮ', 'ヵ', 'ヶ']);
  const chunks = [];
  for (const character of Array.from(value.replace(/[\s、。,.!?！？]/g, ''))) {
    if (smallKana.has(character) && chunks.length) chunks[chunks.length - 1] += character;
    else chunks.push(character);
  }
  return chunks;
}

export function JapaneseStudyPage() {
  const [tab, setTab] = useState('study');
  const [status, setStatus] = useState({ configured: false, checking: true });
  const [notes, setNotes] = useState([]);
  const [level, setLevel] = useState('beginner');
  const [mode, setMode] = useState('lesson');
  const [topic, setTopic] = useState('greetings and everyday conversation');
  const [lesson, setLesson] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [flippedWords, setFlippedWords] = useState({});
  const [selectedChoice, setSelectedChoice] = useState(null);
  const [pronunciationPracticed, setPronunciationPracticed] = useState(false);
  const [noteForm, setNoteForm] = useState(EMPTY_NOTE);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadNotes = useCallback(async () => {
    const [noteRows, tutorStatus] = await Promise.all([api.get('/japanese/notes'), api.get('/japanese/status')]);
    setNotes(noteRows || []);
    setStatus({ ...tutorStatus, checking: false });
  }, []);

  useEffect(() => {
    loadNotes().catch((loadError) => {
      setStatus({ configured: false, checking: false });
      setError(loadError.message || 'Could not open your study scroll.');
    });
  }, [loadNotes]);

  const makeLesson = async () => {
    setLoading(true); setError(''); setLesson(null); setRevealed(false); setSelectedChoice(null); setFlippedWords({}); setPronunciationPracticed(false);
    try {
      const result = await api.post('/japanese/lesson', { mode, level, topic });
      setLesson(result);
    } catch (lessonError) { setError(lessonError.message || 'The tutor could not create a lesson.'); }
    finally { setLoading(false); }
  };

  const saveNote = async (event) => {
    event.preventDefault();
    if (!noteForm.title.trim()) return;
    setSaving(true); setError('');
    try {
      const data = editingId
        ? await api.patch(`/japanese/notes/${editingId}`, noteForm)
        : await api.post('/japanese/notes', noteForm);
      setNotes((existing) => [data, ...existing.filter((note) => note.id !== data.id)]);
      setNoteForm(EMPTY_NOTE); setEditingId(null);
    } catch (saveError) { setError(saveError.message || 'Could not save this scroll.'); }
    finally { setSaving(false); }
  };

  const saveLessonToPhrasebook = async () => {
    if (!lesson) return;
    setSaving(true); setError('');
    try {
      const saved = await api.post('/japanese/notes', {
        kind: 'phrase', title: lesson.title, body: lesson.explanation,
        japaneseText: lesson.japanese, reading: lesson.reading, romaji: lesson.romaji, meaning: lesson.meaning,
      });
      setNotes((existing) => [saved, ...existing]);
      setTab('notes');
    } catch (saveError) { setError(saveError.message || 'Could not save this phrase.'); }
    finally { setSaving(false); }
  };

  const editNote = (note) => {
    setEditingId(note.id);
    setNoteForm({ kind: note.kind, title: note.title, body: note.body, japaneseText: note.japanese_text, reading: note.reading, romaji: note.romaji, meaning: note.meaning });
    setTab('notes');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const deleteNote = async (id) => {
    try {
      await api.delete(`/japanese/notes/${id}`);
      setNotes((existing) => existing.filter((note) => note.id !== id));
      if (editingId === id) { setEditingId(null); setNoteForm(EMPTY_NOTE); }
    } catch (deleteError) { setError(deleteError.message || 'Could not remove this scroll.'); }
  };

  const playJapanese = (text, rate = 0.88) => {
    if (!('speechSynthesis' in window) || !text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ja-JP';
    utterance.rate = rate;
    const voices = window.speechSynthesis.getVoices();
    utterance.voice = voices.find((voice) => voice.lang?.toLowerCase().startsWith('ja')) || null;
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className="japanese-study-page">
      <header className="jstudy-hero">
        <div className="jstudy-hero__seal" aria-hidden="true">学</div>
        <div className="jstudy-hero__copy">
          <div className="jstudy-eyebrow"><span /> SOUL SOCIETY · LANGUAGE DOJO</div>
          <h1>The Japanese Scroll</h1>
          <div className="jstudy-hero__kanji">言葉の道 <i>·</i> The Way of Words</div>
          <p>Collect the words. Practice the sounds. Keep the phrases that stay with you.</p>
          <div className="jstudy-hero__actions">
            <button type="button" className="jstudy-primary" onClick={() => { setTab('study'); document.querySelector('.jstudy-workbench')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}><Sparkles size={16} /> Begin today&apos;s practice <ChevronRight size={16} /></button>
          <span className={`jstudy-ai-status ${status?.configured ? 'is-ready' : ''}`}><i />{status?.checking ? 'Checking tutor…' : status?.configured ? `${status.provider === 'gemini' ? 'Gemini' : 'NVIDIA'} tutor connected` : 'Tutor key not configured'}</span>
          </div>
        </div>
        <div className="jstudy-hero__vertical" aria-hidden="true">一歩ずつ、強くなる。</div>
      </header>

      {!status?.configured && !status?.checking && <div className="jstudy-config-note" role="status">Your scrolls and phrasebook work now. Put <code>GEMINI_API_KEY</code> in the root <code>.env</code>, then restart the server. Gemini is preferred when configured; NVIDIA remains a fallback.</div>}
      {error && <div className="jstudy-error" role="alert"><span>{error}</span><button type="button" aria-label="Dismiss error" onClick={() => setError('')}><X size={17} /></button></div>}

      <nav className="jstudy-tabs" aria-label="Japanese study sections">
        <button type="button" className={tab === 'study' ? 'is-active' : ''} onClick={() => setTab('study')}><Feather size={16} /> Study Scroll</button>
        <button type="button" className={tab === 'notes' ? 'is-active' : ''} onClick={() => setTab('notes')}><Library size={16} /> Notes &amp; Phrasebook <span>{notes.length}</span></button>
      </nav>

      {tab === 'study' ? <section className="jstudy-workbench">
        <div className="jstudy-workbench__top"><div><div className="jstudy-eyebrow jstudy-eyebrow--dark">YOUR DAILY PRACTICE</div><h2>Choose a path for today</h2></div><div className="jstudy-brush-mark" aria-hidden="true">筆</div></div>
        <div className="jstudy-controls">
          <div className="jstudy-mode-list" role="group" aria-label="Practice type">
            {MODES.map(({ id, label, icon: Icon }) => <button key={id} type="button" className={mode === id ? 'is-active' : ''} onClick={() => setMode(id)}><Icon size={16} />{label}</button>)}
          </div>
          <label className="jstudy-level">Study level<select value={level} onChange={(event) => setLevel(event.target.value)}>{STUDY_LEVELS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="jstudy-topic">Today&apos;s focus<input value={topic} maxLength={160} onChange={(event) => setTopic(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') makeLesson(); }} placeholder="e.g. introducing yourself" /></label>
          <button type="button" className="jstudy-primary jstudy-generate" onClick={makeLesson} disabled={loading || status?.checking || !status?.configured}><Sparkles size={16} />{loading ? 'Writing your scroll…' : 'Create lesson'}{loading ? <LoaderCircle className="jstudy-spin" size={16} /> : <ChevronRight size={16} />}</button>
        </div>

        {!lesson && !loading && <div className="jstudy-empty-scroll">
          <div className="jstudy-empty-scroll__seal">守</div>
          <div className="jstudy-empty-scroll__kanji">今日の一歩</div>
          <h3>Your next word is waiting.</h3>
          <p>Pick a focus and ask your AI tutor for a short lesson, a useful phrase, or a quick challenge.</p>
          {!status?.configured && <small>Configure the server key to unlock AI lessons. You can already create and save your own notes below.</small>}
        </div>}

        {loading && <div className="jstudy-loading"><span className="jstudy-loading__seal">学</span><strong>Preparing your lesson</strong><span>The ink is still flowing…</span></div>}

        {lesson && <article className="jstudy-lesson">
          <div className="jstudy-lesson__top"><span className="jstudy-lesson__tag">{level === 'beginner' ? 'BEGINNER PATH' : `JLPT ${level.toUpperCase()}`} · {mode.toUpperCase()}</span><button type="button" className="jstudy-audio" onClick={() => playJapanese(lesson.japanese)} aria-label="Listen to Japanese pronunciation"><Volume2 size={17} /> Listen</button></div>
          <h3>{lesson.title}</h3>
          <div className={`jstudy-flashcard ${revealed ? 'is-revealed' : ''}`} onClick={() => setRevealed((value) => !value)} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setRevealed((value) => !value); }} aria-label="Tap to reveal reading and meaning">
            <span className="jstudy-flashcard__ornament" aria-hidden="true">〰</span>
            <div className="jstudy-flashcard__japanese" lang="ja">{lesson.japanese}</div>
            {revealed ? <div className="jstudy-flashcard__reveal"><span>{lesson.reading}</span><span>{lesson.romaji}</span><strong>{lesson.meaning}</strong></div> : <div className="jstudy-flashcard__hint">Tap to reveal reading · romaji · meaning</div>}
          </div>
          <section className={`jstudy-pronunciation ${pronunciationPracticed ? 'is-complete' : ''}`} aria-label="Japanese pronunciation practice">
            <div className="jstudy-pronunciation__heading"><span className="jstudy-pronunciation__seal">声</span><div><span>LISTEN · ECHO · RELEASE</span><h4>Pronunciation Dojo</h4></div><span className="jstudy-pronunciation__step">{pronunciationPracticed ? 'PRACTICED ✓' : '01 / 03'}</span></div>
            <p>Hear the phrase, tap through its sound units, then say it aloud.</p>
            <div className="jstudy-pronunciation__controls"><button type="button" onClick={() => playJapanese(lesson.japanese, 0.9)}><Volume2 size={15} /> Natural speed</button><button type="button" onClick={() => playJapanese(lesson.japanese, 0.62)}><Volume2 size={15} /> Slow practice</button></div>
            <div className="jstudy-mora-row" lang="ja" aria-label="Tap each Japanese sound unit to hear it">{splitMora(lesson.reading || lesson.japanese).map((mora, index) => <button type="button" key={`${mora}-${index}`} onClick={() => playJapanese(mora, 0.68)}>{mora}</button>)}</div>
            <div className="jstudy-pronunciation__footer"><span>Reading: <strong>{lesson.reading}</strong><i> · </i>{lesson.romaji}</span><button type="button" onClick={() => setPronunciationPracticed((done) => !done)}>{pronunciationPracticed ? 'Practice again' : 'I said it aloud'}</button></div>
          </section>
          <div className="jstudy-explanation"><span className="jstudy-explanation__stamp">文</span><div><strong>How it works</strong><p>{lesson.explanation}</p></div></div>
          <div className="jstudy-example"><div><span>IN A SENTENCE</span><button type="button" onClick={() => playJapanese(lesson.exampleJapanese)} aria-label="Listen to example"><Volume2 size={15} /></button></div><strong lang="ja">{lesson.exampleJapanese}</strong><span>{lesson.exampleReading} · {lesson.exampleRomaji}</span><p>{lesson.exampleMeaning}</p></div>
          <div className="jstudy-vocabulary"><div className="jstudy-section-title"><div><span>小さな語彙</span><h4>Words to carry</h4></div><small>Tap each card to turn it over</small></div><div className="jstudy-vocabulary__grid">{lesson.vocabulary.map((word, index) => <button key={`${word.word}-${index}`} type="button" className={`jstudy-word ${flippedWords[index] ? 'is-flipped' : ''}`} onClick={() => setFlippedWords((current) => ({ ...current, [index]: !current[index] }))}><span lang="ja">{flippedWords[index] ? word.meaning : word.word}</span><small>{flippedWords[index] ? `${word.reading} · ${word.romaji}` : 'Tap to reveal'}</small></button>)}</div></div>
          <div className="jstudy-quiz"><div className="jstudy-section-title"><div><span>小テスト</span><h4>Check your understanding</h4></div></div><p>{lesson.question}</p><div className="jstudy-quiz__choices">{lesson.choices.map((choice, index) => { const answered = selectedChoice !== null; const correct = index === lesson.answerIndex; return <button key={`${choice}-${index}`} type="button" disabled={answered} className={answered && correct ? 'is-correct' : answered && selectedChoice === index ? 'is-wrong' : ''} onClick={() => setSelectedChoice(index)}><span>{String.fromCharCode(65 + index)}</span>{choice}{answered && correct && <Check size={16} />}</button>; })}</div>{selectedChoice !== null && <div className={`jstudy-quiz__feedback ${selectedChoice === lesson.answerIndex ? 'is-correct' : 'is-wrong'}`}>{selectedChoice === lesson.answerIndex ? 'Correct. Nice work!' : 'Not quite—read the explanation, then try the next scroll.'} {lesson.answerExplanation}</div>}</div>
          <footer className="jstudy-lesson__footer"><p>{lesson.encouragement}</p><button type="button" className="jstudy-primary" disabled={saving} onClick={saveLessonToPhrasebook}><Save size={16} />{saving ? 'Saving…' : 'Save to phrasebook'}</button></footer>
        </article>}
      </section> : <section className="jstudy-notebook">
        <div className="jstudy-notebook__grid">
          <form className="jstudy-note-editor" onSubmit={saveNote}>
            <div className="jstudy-eyebrow jstudy-eyebrow--dark">{editingId ? 'REVISE YOUR SCROLL' : 'ADD TO YOUR SCROLLS'}</div>
            <h2>{editingId ? 'Edit a note' : 'Keep a note'}</h2>
            <div className="jstudy-note-editor__kind"><button type="button" className={noteForm.kind === 'note' ? 'is-active' : ''} onClick={() => setNoteForm((note) => ({ ...note, kind: 'note' }))}><Feather size={14} /> Note</button><button type="button" className={noteForm.kind === 'phrase' ? 'is-active' : ''} onClick={() => setNoteForm((note) => ({ ...note, kind: 'phrase' }))}><ScrollText size={14} /> Phrasebook</button></div>
            <label>Title<input required maxLength={160} value={noteForm.title} onChange={(event) => setNoteForm((note) => ({ ...note, title: event.target.value }))} placeholder="A phrase to remember" /></label>
            {noteForm.kind === 'phrase' && <>
              <label>Japanese<textarea lang="ja" rows={2} value={noteForm.japaneseText} onChange={(event) => setNoteForm((note) => ({ ...note, japaneseText: event.target.value }))} placeholder="おはようございます" /></label>
              <div className="jstudy-note-editor__row"><label>Reading<input lang="ja" value={noteForm.reading} onChange={(event) => setNoteForm((note) => ({ ...note, reading: event.target.value }))} placeholder="おはようございます" /></label><label>Romaji<input value={noteForm.romaji} onChange={(event) => setNoteForm((note) => ({ ...note, romaji: event.target.value }))} placeholder="ohayou gozaimasu" /></label></div>
              <label>Meaning<input value={noteForm.meaning} onChange={(event) => setNoteForm((note) => ({ ...note, meaning: event.target.value }))} placeholder="Good morning" /></label>
            </>}
            <label>{noteForm.kind === 'phrase' ? 'Usage / context' : 'Your note'}<textarea rows={4} value={noteForm.body} onChange={(event) => setNoteForm((note) => ({ ...note, body: event.target.value }))} placeholder="Write what you want to remember…" /></label>
            <div className="jstudy-note-editor__actions"><button type="submit" className="jstudy-primary" disabled={saving}><Save size={15} />{saving ? 'Saving…' : editingId ? 'Update scroll' : 'Save scroll'}</button>{editingId && <button type="button" className="jstudy-cancel" onClick={() => { setEditingId(null); setNoteForm(EMPTY_NOTE); }}>Cancel</button>}</div>
          </form>
          <div className="jstudy-saved-notes"><div className="jstudy-eyebrow jstudy-eyebrow--dark">YOUR PERSONAL ARCHIVE</div><h2>Saved scrolls <span>{notes.length}</span></h2>
            {notes.length ? <div className="jstudy-saved-notes__list">{notes.map((note) => <article key={note.id} className="jstudy-saved-note"><div className="jstudy-saved-note__top"><span>{note.kind === 'phrase' ? 'PHRASEBOOK' : 'PERSONAL NOTE'}</span><div><button type="button" onClick={() => editNote(note)} aria-label={`Edit ${note.title}`}><Feather size={15} /></button><button type="button" onClick={() => deleteNote(note.id)} aria-label={`Delete ${note.title}`}><Trash2 size={15} /></button></div></div><h3>{note.title}</h3>{note.japanese_text && <><div className="jstudy-saved-note__jp" lang="ja">{note.japanese_text}</div><div className="jstudy-saved-note__reading">{note.reading} · {note.romaji}</div><p className="jstudy-saved-note__meaning">{note.meaning}</p></>}{note.body && <p className="jstudy-saved-note__body">{note.body}</p>}<time>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(note.updated_at))}</time></article>)}</div> : <div className="jstudy-notes-empty"><div>巻</div><strong>The archive is waiting for its first scroll.</strong><span>Save a phrase from a lesson or write a note on the left.</span></div>}
          </div>
        </div>
      </section>}

      <footer className="jstudy-motto"><span aria-hidden="true">一歩</span><p>Every new word is a small release.<br /><strong>Keep showing up. The language will open.</strong></p><span aria-hidden="true">一歩</span></footer>
    </div>
  );
}
