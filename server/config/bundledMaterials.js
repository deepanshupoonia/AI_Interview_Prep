const osMaterials = [
  ['OS_Interview_Prep_Chapterwise.docx', 'OS Interview Prep Chapterwise', 'Overview', 'Complete'],
  ['01_Introduction_OS_Interview_Prep.docx', 'Introduction to Operating Systems', 'Overview', 'Core'],
  ['02_Processes_and_Scheduling_OS_Interview_Prep.docx', 'Processes and Scheduling', 'Processes', 'Core'],
  ['03_Threads_and_Concurrency_OS_Interview_Prep.docx', 'Threads and Concurrency', 'Threads', 'Medium'],
  ['04_Deadlock_OS_Interview_Prep.docx', 'Deadlock', 'Deadlocks', 'Medium'],
  ['05_Memory_Management_OS_Interview_Prep.docx', 'Memory Management', 'Memory', 'Medium'],
  ['06_Interview_Questions_OS_Interview_Prep.docx', 'OS Interview Questions', 'Interview Questions', 'Practice']
].map(([fileName, title, subtopic, difficulty]) => ({
  fileName,
  title,
  topic: 'Operating Systems',
  subtopic,
  difficulty,
  materialType: 'docx',
  mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  storageKey: `materials/os/${fileName}`
}));

module.exports = { osMaterials };
