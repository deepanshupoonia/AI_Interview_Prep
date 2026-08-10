const STORAGE_KEY = 'interview-prep-progress';

export const getProgress = () => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
};

export const isItemComplete = (progress, sectionId, itemId) => {
  return Boolean(progress?.[sectionId]?.[itemId]);
};

export const getSectionProgress = (section, progress) => {
  const total = section.totalItems || section.items.length;
  const completed = section.totalItems
    ? Object.values(progress?.[section.id] || {}).filter(Boolean).length
    : section.items.filter((item) => isItemComplete(progress, section.id, item.progressId || item.id)).length;

  return {
    completed: Math.min(completed, total),
    total,
    percent: total === 0 ? 0 : Math.round((Math.min(completed, total) / total) * 100)
  };
};

export const getOverallProgress = (sections, progress) => {
  // Keep numeric completed/total for informational purposes, but compute
  // overall percent as the average of per-section percents so each section
  // contributes equally (100 / n percent per section).
  const totals = sections.reduce((summary, section) => {
    const sectionProgress = getSectionProgress(section, progress);

    return {
      completed: summary.completed + sectionProgress.completed,
      total: summary.total + sectionProgress.total
    };
  }, { completed: 0, total: 0 });

  const sectionPercents = sections.map((section) => getSectionProgress(section, progress).percent);
  const averagePercent = sectionPercents.length === 0 ? 0 : Math.round(sectionPercents.reduce((s, v) => s + v, 0) / sectionPercents.length);

  return {
    ...totals,
    percent: averagePercent
  };
};

export const getProgressBySection = (sections, progress) => {
  return sections.reduce((summary, section) => {
    summary[section.id] = getSectionProgress(section, progress).percent;
    return summary;
  }, {});
};

export const toggleProgressItem = (sectionId, itemId) => {
  const progress = getProgress();
  const sectionProgress = progress[sectionId] || {};

  progress[sectionId] = {
    ...sectionProgress,
    [itemId]: !sectionProgress[itemId]
  };

  localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  return progress;
};
