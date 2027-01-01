import { useEffect, useState } from 'react';
import { ConfidenceLevel, DayType, UserPreferences } from '../types';
import { BottomSheet } from './BottomSheet';
import { SelectDropdown } from './SelectDropdown';

interface ProfilePreferencesSheetProps {
  open: boolean;
  onClose: () => void;
  preferences: UserPreferences;
  onSave: (partial: Partial<UserPreferences>) => void;
}

const ALL_SUBJECTS = [
  'Physics',
  'Chemistry',
  'Mathematics',
  'Computer Science',
  'Artificial Intelligence',
  'English',
];

const INTEREST_OPTIONS = ['AI', 'Coding', 'CAD', 'Research', 'Innovation', 'Scholarships', 'Robotics'];

const DAY_TYPES: { id: DayType; label: string }[] = [
  { id: 'school', label: 'School day' },
  { id: 'holiday', label: 'Holiday' },
  { id: 'exam', label: 'Exam prep' },
  { id: 'weekend', label: 'Weekend' },
];

export function ProfilePreferencesSheet({
  open,
  onClose,
  preferences,
  onSave,
}: ProfilePreferencesSheetProps) {
  const isOwner = preferences.workspaceMode === 'owner';
  const [name, setName] = useState(preferences.name);
  const [currentClass, setCurrentClass] = useState(
    preferences.currentClass || (isOwner ? 'Class 11 CBSE' : '')
  );
  const [schoolName, setSchoolName] = useState(
    preferences.schoolName || (isOwner ? 'KV CRPF Saraikhas, Jalandhar' : '')
  );
  const [class10Percentage, setClass10Percentage] = useState(
    preferences.class10Percentage || (isOwner ? '91.4%' : '')
  );
  const [targetPercentage, setTargetPercentage] = useState(
    preferences.targetPercentage || (isOwner ? '95%+' : '')
  );
  const [academicGoals, setAcademicGoals] = useState(preferences.academicGoals || '');
  const [examLabel, setExamLabel] = useState(preferences.examLabel || '');
  const [examDate, setExamDate] = useState(preferences.examDate || '');
  const [schoolStart, setSchoolStart] = useState(preferences.schoolStart || (isOwner ? '07:15' : '08:00'));
  const [schoolEnd, setSchoolEnd] = useState(preferences.schoolEnd || '14:30');
  const [availableStudyHours, setAvailableStudyHours] = useState(
    preferences.availableStudyHours ?? 4
  );
  const [wakeTime, setWakeTime] = useState(preferences.wakeTime || (isOwner ? '06:00' : '06:30'));
  const [sleepTime, setSleepTime] = useState(preferences.sleepTime || '22:30');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(
    preferences.selectedSubjects?.length
      ? preferences.selectedSubjects
      : isOwner
        ? ALL_SUBJECTS
        : []
  );
  const [subjectDurations, setSubjectDurations] = useState<Record<string, number>>(
    preferences.subjectDurations || {}
  );
  const [subjectConfidence, setSubjectConfidence] = useState<Record<string, ConfidenceLevel>>(
    preferences.subjectConfidence || {}
  );
  const [projectsSummary, setProjectsSummary] = useState(preferences.projectsSummary || '');
  const [interests, setInterests] = useState<string[]>(preferences.interests || []);
  const [breakDurationMinutes, setBreakDurationMinutes] = useState(
    preferences.breakDurationMinutes ?? 10
  );
  const [preferredBreakActivities, setPreferredBreakActivities] = useState(
    preferences.preferredBreakActivities || ''
  );
  const [entertainmentActivities, setEntertainmentActivities] = useState(
    preferences.entertainmentActivities || ''
  );
  const [dayType, setDayType] = useState<DayType>(preferences.dayType ?? 'school');

  useEffect(() => {
    if (!open) return;
    setName(preferences.name);
    setCurrentClass(preferences.currentClass || (isOwner ? 'Class 11 CBSE' : ''));
    setSchoolName(preferences.schoolName || (isOwner ? 'KV CRPF Saraikhas, Jalandhar' : ''));
    setClass10Percentage(preferences.class10Percentage || (isOwner ? '91.4%' : ''));
    setTargetPercentage(preferences.targetPercentage || (isOwner ? '95%+' : ''));
    setAcademicGoals(preferences.academicGoals || '');
    setExamLabel(preferences.examLabel || '');
    setExamDate(preferences.examDate || '');
    setSchoolStart(preferences.schoolStart || (isOwner ? '07:15' : '08:00'));
    setSchoolEnd(preferences.schoolEnd || '14:30');
    setAvailableStudyHours(preferences.availableStudyHours ?? 4);
    setWakeTime(preferences.wakeTime || (isOwner ? '06:00' : '06:30'));
    setSleepTime(preferences.sleepTime || '22:30');
    setSelectedSubjects(
      preferences.selectedSubjects?.length
        ? preferences.selectedSubjects
        : isOwner
          ? ALL_SUBJECTS
          : []
    );
    setSubjectDurations(preferences.subjectDurations || {});
    setSubjectConfidence(preferences.subjectConfidence || {});
    setProjectsSummary(preferences.projectsSummary || '');
    setInterests(preferences.interests || []);
    setBreakDurationMinutes(preferences.breakDurationMinutes ?? 10);
    setPreferredBreakActivities(preferences.preferredBreakActivities || '');
    setEntertainmentActivities(preferences.entertainmentActivities || '');
    setDayType(preferences.dayType ?? 'school');
  }, [open, preferences, isOwner]);

  const toggleSubject = (subj: string) => {
    setSelectedSubjects((prev) =>
      prev.includes(subj) ? prev.filter((s) => s !== subj) : [...prev, subj]
    );
  };

  const toggleInterest = (item: string) => {
    setInterests((prev) =>
      prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item]
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      name: name.trim() || (isOwner ? 'Astha' : 'Student'),
      currentClass: currentClass.trim() || (isOwner ? 'Class 11 CBSE' : ''),
      schoolName: schoolName.trim(),
      class10Percentage: class10Percentage.trim(),
      targetPercentage: targetPercentage.trim(),
      academicGoals: academicGoals.trim(),
      examLabel: examLabel.trim(),
      examDate: examDate.trim(),
      schoolStart,
      schoolEnd,
      schoolTimings:
        preferences.hasFixedSchoolHours === false ? 'Flexible / Self-paced' : `${schoolStart}–${schoolEnd}`,
      availableStudyHours: Math.max(1, Math.min(12, Number(availableStudyHours) || 4)),
      wakeTime,
      sleepTime,
      selectedSubjects:
        selectedSubjects.length > 0 ? selectedSubjects : isOwner ? ALL_SUBJECTS : [],
      subjectDurations,
      subjectConfidence,
      projectsSummary: projectsSummary.trim(),
      interests,
      breakDurationMinutes: Math.max(5, Math.min(45, Number(breakDurationMinutes) || 10)),
      preferredBreakActivities: preferredBreakActivities.trim(),
      entertainmentActivities: entertainmentActivities.trim(),
      dayType,
    });
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="My Profile & Preferences"
      maxWidthClass="max-w-2xl"
      tall
    >
      <form
        onSubmit={handleSave}
        className="flex flex-col gap-gutter-md"
      >
        <p className="font-body text-[12px] text-secondary-text -mt-1">
          ASAA uses these details automatically when prioritizing tasks, building timetables, and
          replying in AI Assistant. Edit anytime.
        </p>

        {/* Identity & Class */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-bold text-secondary-text">Name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-xl border border-outline bg-background px-3 py-2 font-body text-[13px]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-bold text-secondary-text">
              Current class
            </span>
            <input
              type="text"
              value={currentClass}
              onChange={(e) => setCurrentClass(e.target.value)}
              placeholder="e.g., Class 11 CBSE"
              className="rounded-xl border border-outline bg-background px-3 py-2 font-body text-[13px]"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
          <label className="flex flex-col gap-1 sm:col-span-1">
            <span className="font-label text-[11px] font-bold text-secondary-text">School</span>
            <input
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder={isOwner ? 'KV CRPF Saraikhas, Jalandhar' : 'Your school or college'}
              className="rounded-xl border border-outline bg-background px-3 py-2 font-body text-[13px]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-bold text-secondary-text">Class 10 %</span>
            <input
              type="text"
              value={class10Percentage}
              onChange={(e) => setClass10Percentage(e.target.value)}
              placeholder={isOwner ? '91.4%' : 'Optional'}
              className="rounded-xl border border-outline bg-background px-3 py-2 font-mono text-[13px]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-bold text-secondary-text">Target % (11/12)</span>
            <input
              type="text"
              value={targetPercentage}
              onChange={(e) => setTargetPercentage(e.target.value)}
              placeholder={isOwner ? '95%+' : 'e.g., 90%+'}
              className="rounded-xl border border-outline bg-background px-3 py-2 font-mono text-[13px]"
            />
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-label text-[11px] font-bold text-secondary-text">
            Academic goals
          </span>
          <input
            type="text"
            value={academicGoals}
            onChange={(e) => setAcademicGoals(e.target.value)}
            placeholder="e.g., Strong NCERT concepts in Physics, Chemistry & Maths"
            className="rounded-xl border border-outline bg-background px-3 py-2 font-body text-[13px]"
          />
        </label>

        {/* Exam & Routine */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-bold text-secondary-text">
              Upcoming exam label
            </span>
            <input
              type="text"
              value={examLabel}
              onChange={(e) => setExamLabel(e.target.value)}
              placeholder="e.g., PT2 Exams"
              className="rounded-xl border border-outline bg-background px-3 py-2 font-body text-[13px]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-bold text-secondary-text">
              Exam date (leave blank if unannounced)
            </span>
            <input
              type="date"
              value={/^\d{4}-\d{2}-\d{2}$/.test(examDate) ? examDate : ''}
              onChange={(e) => setExamDate(e.target.value)}
              className="rounded-xl border border-outline bg-background px-3 py-2 font-mono text-[12px]"
            />
            {examDate && !/^\d{4}-\d{2}-\d{2}$/.test(examDate) && (
              <span className="font-body text-[11px] text-primary">
                Currently saved: &ldquo;{examDate}&rdquo; (pick a date above to change)
              </span>
            )}
          </label>
        </div>

        {/* School Timings & Study Hours */}
        <div className="bg-surface-cream rounded-2xl p-gutter-md border border-outline flex flex-col gap-gutter-sm">
          <span className="font-label text-[12px] font-bold text-on-surface">
            School timings &amp; daily routine
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
            <label className="flex flex-col gap-1">
              <span className="font-label text-[11px] font-bold text-secondary-text">
                School start
              </span>
              <input
                type="time"
                value={schoolStart}
                onChange={(e) => setSchoolStart(e.target.value)}
                className="rounded-xl border border-outline bg-surface px-2 py-1.5 font-mono text-[12px]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[11px] font-bold text-secondary-text">
                School end
              </span>
              <input
                type="time"
                value={schoolEnd}
                onChange={(e) => setSchoolEnd(e.target.value)}
                className="rounded-xl border border-outline bg-surface px-2 py-1.5 font-mono text-[12px]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[11px] font-bold text-secondary-text">Wake</span>
              <input
                type="time"
                value={wakeTime}
                onChange={(e) => setWakeTime(e.target.value)}
                className="rounded-xl border border-outline bg-surface px-2 py-1.5 font-mono text-[12px]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[11px] font-bold text-secondary-text">Sleep</span>
              <input
                type="time"
                value={sleepTime}
                onChange={(e) => setSleepTime(e.target.value)}
                className="rounded-xl border border-outline bg-surface px-2 py-1.5 font-mono text-[12px]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm pt-1">
            <label className="flex flex-col gap-1">
              <span className="font-label text-[11px] font-bold text-secondary-text">
                Available study hours / day
              </span>
              <input
                type="number"
                min={1}
                max={12}
                step={0.5}
                value={availableStudyHours}
                onChange={(e) => setAvailableStudyHours(Number(e.target.value) || 4)}
                className="rounded-xl border border-outline bg-surface px-3 py-1.5 font-mono text-[12px] tabular-nums"
              />
            </label>
            <div className="flex flex-col gap-1">
              <span className="font-label text-[11px] font-bold text-secondary-text">
                Default day type
              </span>
              <div className="flex flex-wrap gap-1">
                {DAY_TYPES.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDayType(d.id)}
                    className={`px-2.5 py-1 rounded-full font-label text-[11px] font-bold border ${
                      dayType === d.id
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface text-secondary-text border-outline'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Subjects, Durations & Confidence */}
        <div className="bg-background rounded-2xl p-gutter-md border border-outline flex flex-col gap-gutter-sm">
          <span className="font-label text-[12px] font-bold text-on-surface">
            Subjects, preferred durations &amp; confidence
          </span>
          <div className="flex flex-wrap gap-1.5">
            {ALL_SUBJECTS.map((subj) => {
              const active = selectedSubjects.includes(subj);
              return (
                <button
                  key={subj}
                  type="button"
                  onClick={() => toggleSubject(subj)}
                  className={`px-3 py-1 rounded-full font-label text-[11px] font-bold border ${
                    active
                      ? 'bg-surface-lavender text-primary border-outline-strong'
                      : 'bg-surface text-secondary-text border-outline'
                  }`}
                >
                  {subj}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 pt-1">
            {(isOwner
              ? [...selectedSubjects, 'Farmer Buddy', 'Robotics', 'QUANTARA']
              : selectedSubjects
            ).map((area) => (
              <div
                key={area}
                className="flex flex-wrap items-center justify-between gap-2 bg-surface rounded-xl px-3 py-2 border border-outline"
              >
                <span className="font-body text-[13px] font-bold text-on-surface min-w-[130px]">
                  {area}
                </span>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1 text-[11px] text-secondary-text font-mono">
                    <input
                      type="number"
                      min={15}
                      max={120}
                      step={5}
                      value={
                        subjectDurations[area] ??
                        (['Physics', 'Chemistry', 'Mathematics'].includes(area)
                          ? 50
                          : ['Farmer Buddy', 'Robotics'].includes(area)
                            ? 75
                            : area === 'QUANTARA'
                              ? 60
                              : area === 'English'
                                ? 40
                                : 45)
                      }
                      onChange={(e) =>
                        setSubjectDurations((prev) => ({
                          ...prev,
                          [area]: Math.max(15, Math.min(120, Number(e.target.value) || 45)),
                        }))
                      }
                      className="w-14 rounded-lg border border-outline bg-background px-1.5 py-0.5 text-center tabular-nums"
                    />
                    min
                  </label>
                  {ALL_SUBJECTS.includes(area) && (
                    <div className="w-[108px] shrink-0">
                      <SelectDropdown
                        size="sm"
                        ariaLabel={`${area} confidence`}
                        value={subjectConfidence[area] ?? 'medium'}
                        onChange={(v) =>
                          setSubjectConfidence((prev) => ({
                            ...prev,
                            [area]: v as ConfidenceLevel,
                          }))
                        }
                        options={[
                          { value: 'low', label: 'Low conf.' },
                          { value: 'medium', label: 'Medium' },
                          { value: 'high', label: 'High conf.' },
                        ]}
                      />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Projects & Interests */}
        <label className="flex flex-col gap-1">
          <span className="font-label text-[11px] font-bold text-secondary-text">
            Ongoing projects
          </span>
          <input
            type="text"
            value={projectsSummary}
            onChange={(e) => setProjectsSummary(e.target.value)}
            placeholder={isOwner ? 'Farmer Buddy, Robotics, QUANTARA' : 'e.g., Science fair app, portfolio'}
            className="rounded-xl border border-outline bg-background px-3 py-2 font-body text-[13px]"
          />
        </label>

        <div className="flex flex-col gap-1">
          <span className="font-label text-[11px] font-bold text-secondary-text">Interests</span>
          <div className="flex flex-wrap gap-1.5">
            {INTEREST_OPTIONS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => toggleInterest(item)}
                className={`px-3 py-1 rounded-full font-label text-[11px] font-bold border ${
                  interests.includes(item)
                    ? 'bg-surface-peach text-on-surface-peach border-outline-strong'
                    : 'bg-surface text-secondary-text border-outline'
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        {/* Breaks & Leisure */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-bold text-secondary-text">
              Break (min)
            </span>
            <input
              type="number"
              min={5}
              max={45}
              value={breakDurationMinutes}
              onChange={(e) => setBreakDurationMinutes(Number(e.target.value) || 10)}
              className="rounded-xl border border-outline bg-background px-3 py-2 font-mono text-[12px] tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="font-label text-[11px] font-bold text-secondary-text">
              Preferred break activities
            </span>
            <input
              type="text"
              value={preferredBreakActivities}
              onChange={(e) => setPreferredBreakActivities(e.target.value)}
              placeholder="Water, stretch, short walk"
              className="rounded-xl border border-outline bg-background px-3 py-2 font-body text-[13px]"
            />
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-label text-[11px] font-bold text-secondary-text">
            Guilt-free leisure &amp; entertainment
          </span>
          <input
            type="text"
            value={entertainmentActivities}
            onChange={(e) => setEntertainmentActivities(e.target.value)}
            placeholder="Anime, movies, music, sketching"
            className="rounded-xl border border-outline bg-background px-3 py-2 font-body text-[13px]"
          />
        </label>

        <button
          type="submit"
          className="sticky bottom-0 w-full min-h-[48px] py-gutter-md rounded-full bg-primary text-on-primary font-label text-[14px] font-bold clay-btn mt-1"
        >
          Save profile &amp; preferences
        </button>
      </form>
    </BottomSheet>
  );
}
