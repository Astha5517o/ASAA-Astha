import {
  AchievementRecord,
  AppState,
  PriorityTask,
  ReadinessCategory,
  ScholarshipItem,
  VerificationTier,
  WeeklyReviewRecord,
} from '../types';
import { getISTDateString } from './taskParser';

export interface ReadinessItem {
  id: ReadinessCategory;
  title: string;
  currentEvidence: string;
  missingEvidence: string;
  nextAction: string;
  documentedCount: number;
  verifiedCount: number;
  targetCount: number;
  progressLabel: string;
  verificationStatus: 'verified' | 'partial' | 'needs-evidence';
}

function tierRank(tier: VerificationTier | undefined): number {
  if (tier === 'officially-verified') return 2;
  if (tier === 'document-uploaded') return 1;
  return 0;
}

/**
 * Transparent 8-category Scholarship Readiness assessment based purely on
 * documented/verified workspace records. Intentionally returns NO arbitrary
 * "chance of winning" percentage.
 */
export function computeReadinessDashboard(state: Pick<AppState, 'preferences' | 'subjects' | 'projects' | 'scholarships'>): ReadinessItem[] {
  const records = state.scholarships?.records ?? [];
  const opps = state.scholarships?.opportunities ?? [];
  const drafts = state.scholarships?.studioDrafts;
  const mainScholarships = opps.filter((o) => o.category === 'scholarship');

  const realChapters = state.subjects.flatMap((s) =>
    s.chapters.filter((c) => !c.title.toLowerCase().includes('add pt2 chapters'))
  );
  const confidentChapters = realChapters.filter((c) => c.status === 'completed');
  const weakChapters = realChapters.filter(
    (c) => c.status === 'needs-revision' || c.mistakesCount > 0 || c.difficulty === 'hard'
  );

  const byCat = (cat: ReadinessCategory) =>
    records.filter((r) => r.readinessCategory === cat);
  const verifiedOf = (list: AchievementRecord[]) =>
    list.filter((r) => r.verificationStatus === 'officially-verified').length;
  const uploadedOrVerifiedOf = (list: AchievementRecord[]) =>
    list.filter((r) => tierRank(r.verificationStatus) >= 1).length;

  const farmerBuddy = state.projects.find(
    (p) => p.projectTier === 'flagship' || p.id === 'proj-farmer-buddy'
  );
  const fbDone = farmerBuddy ? farmerBuddy.cards.filter((c) => c.column === 'done').length : 0;
  const fbHasLinks = Boolean(farmerBuddy?.githubUrl?.trim()) || Boolean(farmerBuddy?.demoVideoUrl?.trim());
  const fbHasLimits = Boolean(
    farmerBuddy?.accuracyLimitations &&
      !farmerBuddy.accuracyLimitations.toLowerCase().includes('add real test variance')
  );

  const sciRecs = byCat('scientific-achievements');
  const leadRecs = byCat('leadership-community');
  const projRecs = byCat('innovation-projects');
  const resRecs = byCat('research-curiosity');
  const langRecs = byCat('language-exam');
  const docRecs = byCat('application-docs');

  const verifiedOpps = mainScholarships.filter((o) => o.verificationStatus === 'verified');
  const hasRealTranscripts = docRecs.some((r) => /transcript|marksheet|class 10/i.test(r.title));
  const hasPassport = docRecs.some((r) => /passport/i.test(r.title));
  const hasCV = Boolean(drafts?.cvNotes?.trim());
  const hasPS = Boolean(drafts?.personalStatement?.trim());
  const hasSOP = Boolean(drafts?.sopDraft?.trim());
  const hasPortfolio = Boolean(drafts?.portfolioSummary?.trim());
  const hasRecNotes = Boolean(drafts?.recommendationNotes?.trim());
  const hasInterviewNotes = Boolean(drafts?.interviewNotes?.trim());
  const hasExamNotes = Boolean(drafts?.examPrepNotes?.trim());

  const statusFor = (verified: number, documented: number, target: number): ReadinessItem['verificationStatus'] => {
    if (verified >= Math.min(target, 2) && documented >= target) return 'verified';
    if (documented > 0 || verified > 0) return 'partial';
    return 'needs-evidence';
  };

  return [
    {
      id: 'academic-excellence',
      title: 'Academic excellence',
      currentEvidence:
        `Class 10: ${state.preferences.class10Percentage || 'Not recorded'} · Target: ${state.preferences.targetPercentage || '95%+'} · ` +
        (realChapters.length > 0
          ? `${confidentChapters.length}/${realChapters.length} chapters confident`
          : 'Syllabus not yet uploaded'),
      missingEvidence:
        realChapters.length === 0
          ? 'Real Class 11 syllabus chapters and official marksheet uploads.'
          : weakChapters.length > 0
            ? `${weakChapters.length} chapter(s) marked hard/revision-due; add Class 11 test scores.`
            : 'Upload official Class 10/11 marksheets in Evidence Vault.',
      nextAction:
        realChapters.length === 0
          ? 'Upload your official Class 11 PCM + CS syllabus in Study.'
          : 'Log active recall & practice for your weakest PCM chapter.',
      documentedCount: (state.preferences.class10Percentage ? 1 : 0) + (realChapters.length > 0 ? 1 : 0) + (confidentChapters.length > 0 ? 1 : 0),
      verifiedCount: hasRealTranscripts ? 1 : 0,
      targetCount: 3,
      progressLabel:
        realChapters.length > 0
          ? `${confidentChapters.length}/${realChapters.length} chapters confident`
          : 'Profile set · syllabus needed',
      verificationStatus: statusFor(hasRealTranscripts ? 1 : 0, confidentChapters.length > 0 ? 2 : 1, 3),
    },
    {
      id: 'scientific-achievements',
      title: 'Scientific achievements',
      currentEvidence:
        sciRecs.length > 0
          ? `${sciRecs.length} record(s) logged (${verifiedOf(sciRecs)} officially verified, ${uploadedOrVerifiedOf(sciRecs)} with docs).`
          : 'No scientific records logged.',
      missingEvidence:
        verifiedOf(sciRecs) < sciRecs.length
          ? 'Attach official certificates for RSBVP regional/national, verify exact INSPIRE-MANAK statuses, and confirm YIIC ranking.'
          : 'All current records verified.',
      nextAction: 'Verify both INSPIRE-MANAK statuses and upload RSBVP official letters.',
      documentedCount: uploadedOrVerifiedOf(sciRecs),
      verifiedCount: verifiedOf(sciRecs),
      targetCount: Math.max(2, sciRecs.length),
      progressLabel: `${verifiedOf(sciRecs)}/${sciRecs.length || 2} verified`,
      verificationStatus: statusFor(verifiedOf(sciRecs), uploadedOrVerifiedOf(sciRecs), Math.max(2, sciRecs.length)),
    },
    {
      id: 'innovation-projects',
      title: 'Innovation & technical projects',
      currentEvidence:
        `Farmer Buddy: ${fbDone}/${farmerBuddy?.cards.length ?? 0} tracked cards done` +
        (projRecs.length > 0 ? ` · ${projRecs.length} vault log(s)` : ''),
      missingEvidence: [
        !fbHasLinks ? 'GitHub repo link & demo video' : null,
        !fbHasLimits ? 'Real test readings & accuracy limitations' : null,
        !hasPortfolio ? 'Verified project portfolio summary' : null,
      ]
        .filter(Boolean)
        .join(', ') || 'Keep updating milestones with evidence.',
      nextAction: !fbHasLinks
        ? 'Add Farmer Buddy GitHub URL, demo video link, and real bench test readings.'
        : 'Complete next Farmer Buddy milestone and log evidence.',
      documentedCount: (fbDone > 0 ? 1 : 0) + (fbHasLinks ? 1 : 0) + (fbHasLimits ? 1 : 0) + uploadedOrVerifiedOf(projRecs),
      verifiedCount: verifiedOf(projRecs) + (fbHasLinks ? 1 : 0),
      targetCount: 4,
      progressLabel: `${(fbDone > 0 ? 1 : 0) + (fbHasLinks ? 1 : 0) + (fbHasLimits ? 1 : 0) + uploadedOrVerifiedOf(projRecs)}/4 elements`,
      verificationStatus: statusFor(verifiedOf(projRecs) + (fbHasLinks ? 1 : 0), fbDone > 0 ? 1 : 0, 4),
    },
    {
      id: 'leadership-community',
      title: 'Leadership & community contribution',
      currentEvidence:
        leadRecs.length > 0
          ? `${leadRecs.length} record(s) logged (${verifiedOf(leadRecs)} officially verified).`
          : 'No leadership/community records logged.',
      missingEvidence:
        verifiedOf(leadRecs) < leadRecs.length
          ? 'Upload Rajya Puraskar certificate & Smile Foundation participation letter with actual contribution notes.'
          : 'Add ongoing Class 11–12 community impact.',
      nextAction: 'Attach Scouts & Guides Rajya Puraskar PDF and Smile Foundation volunteer log.',
      documentedCount: uploadedOrVerifiedOf(leadRecs),
      verifiedCount: verifiedOf(leadRecs),
      targetCount: Math.max(2, leadRecs.length),
      progressLabel: `${verifiedOf(leadRecs)}/${leadRecs.length || 2} verified`,
      verificationStatus: statusFor(verifiedOf(leadRecs), uploadedOrVerifiedOf(leadRecs), Math.max(2, leadRecs.length)),
    },
    {
      id: 'research-curiosity',
      title: 'Research & intellectual curiosity',
      currentEvidence:
        resRecs.length > 0
          ? `${resRecs.length} learning/research record(s) (${verifiedOf(resRecs)} verified).`
          : 'No certificates or research outputs logged.',
      missingEvidence:
        uploadedOrVerifiedOf(resRecs) < resRecs.length
          ? 'Upload Elements of AI & HP LIFE certificates; add a documented QUANTARA research output.'
          : 'Publish a concrete QUANTARA research summary or reading note.',
      nextAction: 'Upload Elements of AI & HP LIFE PDFs into Evidence Vault.',
      documentedCount: uploadedOrVerifiedOf(resRecs),
      verifiedCount: verifiedOf(resRecs),
      targetCount: 3,
      progressLabel: `${uploadedOrVerifiedOf(resRecs)}/3 documented`,
      verificationStatus: statusFor(verifiedOf(resRecs), uploadedOrVerifiedOf(resRecs), 3),
    },
    {
      id: 'communication-interview',
      title: 'Communication & interview readiness',
      currentEvidence: [
        hasPS ? 'Personal statement started' : null,
        hasSOP ? 'SOP started' : null,
        hasInterviewNotes ? 'Interview notes saved' : null,
      ]
        .filter(Boolean)
        .join(' · ') || 'No essays or interview practice notes saved yet.',
      missingEvidence: [
        !hasPS ? 'Personal Statement draft' : null,
        !hasInterviewNotes ? 'Practice explaining Farmer Buddy & motivation' : null,
        !hasRecNotes ? 'Teacher recommendation brief' : null,
      ]
        .filter(Boolean)
        .join(', ') || 'Refine with teacher feedback.',
      nextAction: 'Draft a 2-minute explanation of Farmer Buddy (problem, readings, limitations) in Application Studio.',
      documentedCount: (hasPS ? 1 : 0) + (hasSOP ? 1 : 0) + (hasInterviewNotes ? 1 : 0),
      verifiedCount: hasInterviewNotes && hasPS ? 1 : 0,
      targetCount: 3,
      progressLabel: `${(hasPS ? 1 : 0) + (hasSOP ? 1 : 0) + (hasInterviewNotes ? 1 : 0)}/3 drafts started`,
      verificationStatus: statusFor(0, (hasPS ? 1 : 0) + (hasSOP ? 1 : 0) + (hasInterviewNotes ? 1 : 0), 3),
    },
    {
      id: 'language-exam',
      title: 'Language & examination preparation',
      currentEvidence:
        (hasExamNotes ? 'Exam prep notes started' : 'No exam prep plan saved') +
        (langRecs.length > 0 ? ` · ${langRecs.length} score/log record(s)` : ''),
      missingEvidence:
        'Verified test/language requirements per country (e.g., MEXT exams, TOPIK/IELTS if required, SAT/university tests).',
      nextAction: 'Verify exam requirements on official MEXT & GKS portals and record a study baseline.',
      documentedCount: (hasExamNotes ? 1 : 0) + langRecs.length,
      verifiedCount: verifiedOf(langRecs),
      targetCount: 2,
      progressLabel: `${(hasExamNotes ? 1 : 0) + uploadedOrVerifiedOf(langRecs)}/2 tracked`,
      verificationStatus: statusFor(verifiedOf(langRecs), (hasExamNotes ? 1 : 0) + langRecs.length, 2),
    },
    {
      id: 'application-docs',
      title: 'Application documentation',
      currentEvidence:
        `${verifiedOpps.length}/${mainScholarships.length} scholarship routes officially verified · ` +
        `CV: ${hasCV ? 'drafted' : 'missing'} · Passport: ${hasPassport ? 'logged' : 'not logged'}`,
      missingEvidence: [
        verifiedOpps.length === 0 ? 'Verify official dates/funding on scholarship portals' : null,
        !hasRealTranscripts ? 'Class 10/11 transcripts' : null,
        !hasPassport ? 'Passport readiness check' : null,
        !hasCV ? 'Scholarship CV draft' : null,
        !hasRecNotes ? 'Recommendation request prep' : null,
      ]
        .filter(Boolean)
        .join(', ') || 'Keep official circulars re-verified each cycle.',
      nextAction: 'Verify official deadlines & full-vs-partial funding for MEXT and GKS first.',
      documentedCount: (verifiedOpps.length > 0 ? 1 : 0) + (hasRealTranscripts ? 1 : 0) + (hasPassport ? 1 : 0) + (hasCV ? 1 : 0),
      verifiedCount: verifiedOpps.length > 0 && hasRealTranscripts ? 2 : verifiedOpps.length > 0 ? 1 : 0,
      targetCount: 4,
      progressLabel: `${(verifiedOpps.length > 0 ? 1 : 0) + (hasRealTranscripts ? 1 : 0) + (hasPassport ? 1 : 0) + (hasCV ? 1 : 0)}/4 essentials`,
      verificationStatus: statusFor(verifiedOpps.length > 0 ? 1 : 0, (hasCV ? 1 : 0) + (hasRealTranscripts ? 1 : 0), 4),
    },
  ];
}

export function generateScholarshipActionTasks(opp: ScholarshipItem): PriorityTask[] {
  const today = getISTDateString();
  const baseId = `sch-act-${opp.id}-${Date.now()}`;
  const tasks: PriorityTask[] = [];
  const deadline = opp.deadline && opp.deadline.trim() ? opp.deadline.trim() : undefined;
  const isExplicit = Boolean(deadline);

  if (opp.verificationStatus !== 'verified') {
    tasks.push({
      id: `${baseId}-verify`,
      title: `Verify official ${opp.name} rules & deadline`,
      subject: 'Scholarship',
      category: 'Scholarship',
      priority: isExplicit ? 'high' : 'medium',
      done: false,
      durationMinutes: 25,
      workingDate: today,
      deadline,
      isDeadlineExplicit: isExplicit,
      whyItMatters: `Prevents planning around outdated or partial funding info for ${opp.name}.`,
      expectedOutcome: 'Confirm eligibility, exact deadline, tuition/stipend/travel coverage, and update verification date.',
      evidenceToSave: 'Save official circular URL & last verified date inside ASAA Scholarships.',
    });
  }

  const unchecked = (opp.checklist || []).filter((c) => !c.done).slice(0, 2);
  unchecked.forEach((item, idx) => {
    tasks.push({
      id: `${baseId}-chk-${idx}`,
      title: `${opp.name}: ${item.text}`,
      subject: 'Scholarship',
      category: 'Scholarship',
      priority: isExplicit ? 'high' : 'medium',
      done: false,
      durationMinutes: 25,
      workingDate: today,
      deadline,
      isDeadlineExplicit: isExplicit,
      whyItMatters: `Required step toward submitting a verified ${opp.name} application.`,
      expectedOutcome: `Finish "${item.text}" cleanly with official proof.`,
      evidenceToSave: 'Upload certificate, link, or screenshot to Evidence Vault.',
    });
  });

  if (opp.requiredDocuments && opp.requiredDocuments.length > 0 && tasks.length < 3) {
    tasks.push({
      id: `${baseId}-docs`,
      title: `Audit documents for ${opp.name}`,
      subject: 'Scholarship',
      category: 'Scholarship',
      priority: 'medium',
      done: false,
      durationMinutes: 30,
      workingDate: today,
      deadline,
      isDeadlineExplicit: isExplicit,
      whyItMatters: `Avoids last-minute scrambling for ${opp.requiredDocuments.slice(0, 2).join(', ')}.`,
      expectedOutcome: 'List which required documents exist vs need school signature or upload.',
      evidenceToSave: 'Update Application Studio / Evidence Vault status for each document.',
    });
  }

  return tasks;
}

export function generateWeeklyReviewDraft(state: AppState): WeeklyReviewRecord['answers'] {
  const realChapters = state.subjects.flatMap((s) =>
    s.chapters
      .filter((c) => !c.title.toLowerCase().includes('add pt2 chapters'))
      .map((c) => ({ subject: s.shortName, ch: c }))
  );
  const confident = realChapters.filter((x) => x.ch.status === 'completed');
  const weak = realChapters
    .filter((x) => x.ch.status === 'needs-revision' || x.ch.mistakesCount > 0 || x.ch.difficulty === 'hard')
    .slice(0, 5);

  const weekAgo = Date.now() - 7 * 86400000;
  const recentFocus = state.focusHistory.filter((s) => new Date(s.completedAt).getTime() >= weekAgo);
  const recentMins = recentFocus.reduce((acc, s) => acc + s.minutes, 0);

  const verifiedRecords = (state.scholarships?.records ?? []).filter(
    (r) => r.verificationStatus !== 'self-reported'
  );
  const pendingVerifyRecords = (state.scholarships?.records ?? []).filter(
    (r) => r.verificationStatus === 'self-reported'
  );
  const mainOpps = (state.scholarships?.opportunities ?? []).filter(
    (o) => o.category === 'scholarship'
  );
  const verifiedOpps = mainOpps.filter((o) => o.verificationStatus === 'verified');

  const doneMilestones = state.projects.flatMap((p) =>
    p.milestones.filter((m) => m.done).map((m) => `${p.name}: ${m.title}`)
  );

  const secondaryMins = recentFocus
    .filter((s) => /robot|asaa|instagram|scroll/i.test(`${s.subject} ${s.title}`))
    .reduce((acc, s) => acc + s.minutes, 0);

  const drafts = state.scholarships?.studioDrafts;
  const missingDrafts = [
    !drafts?.cvNotes?.trim() ? 'Scholarship CV' : null,
    !drafts?.personalStatement?.trim() ? 'Personal Statement' : null,
    !drafts?.sopDraft?.trim() ? 'SOP' : null,
    !drafts?.portfolioSummary?.trim() ? 'Project Portfolio' : null,
    !drafts?.recommendationNotes?.trim() ? 'Recommendation Prep' : null,
    !drafts?.interviewNotes?.trim() ? 'Interview Prep' : null,
  ].filter(Boolean);

  return {
    academicImprovements:
      realChapters.length > 0
        ? `${confident.length}/${realChapters.length} chapters verified confident; ${recentMins} focus mins logged in the last 7 days.`
        : `Syllabus not yet uploaded (${recentMins} focus mins logged this week). Activity alone does not equal mastery.`,
    weakChapters:
      weak.length > 0
        ? weak.map((x) => `${x.subject}: ${x.ch.title} (${x.ch.mistakesCount} mistakes)`).join('; ')
        : realChapters.length === 0
          ? 'Upload real chapters and log mistakes/tests to expose weak areas.'
          : 'No chapters flagged hard/revision-due right now — test yourself to be sure.',
    projectMilestone:
      doneMilestones.length > 0
        ? doneMilestones.join('; ')
        : 'No project milestone marked done yet — focus on one Farmer Buddy testable step.',
    newEvidence:
      `${verifiedRecords.length} record(s) have uploaded or official proof. ${pendingVerifyRecords.length} record(s) are still self-reported and need documents.`,
    verifiedScholarships:
      `${verifiedOpps.length}/${mainOpps.length} scholarship routes officially verified. Do not assume unverified deadlines or stipends.`,
    remainingAppPrep:
      missingDrafts.length > 0
        ? `Still blank: ${missingDrafts.join(', ')}.`
        : 'All core Application Studio sections have working drafts.',
    lowOutcomeTimeSinks:
      secondaryMins > 0
        ? `${secondaryMins} mins logged on secondary builds/distractions this week — check whether PCM & tests were protected first.`
        : 'Check honestly where unplanned phone/browsing time went outside focus sessions.',
    nextWeekTopFive:
      '1. Weakest PCM chapter (practice + recall)\n2. CS/AI schoolwork\n3. One Farmer Buddy milestone with real evidence\n4. Verify one scholarship circular officially\n5. Upload 1–2 missing certificates to Evidence Vault',
  };
}

export function buildVerifiedAchievementsSnippet(records: AchievementRecord[]): string {
  const lines = records.map((r) => {
    const label = r.honestLabel ? `[${r.honestLabel}]` : '';
    const tier =
      r.verificationStatus === 'officially-verified'
        ? 'Officially verified'
        : r.verificationStatus === 'document-uploaded'
          ? 'Document uploaded'
          : 'Self-reported (needs verification)';
    return `- ${r.title} ${label} — ${r.organizer || 'Organizer TBD'} (${r.date}) · ${tier}`;
  });
  return lines.join('\n');
}

function downloadFile(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportEvidenceRegisterCSV(records: AchievementRecord[]): void {
  const esc = (v?: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const headers = [
    'Title',
    'Category',
    'Honest Label',
    'Verification Status',
    'Organizer',
    'Date',
    'Contribution',
    'Evidence Kind',
    'File / Link',
    'Verification Note',
  ];
  const rows = records.map((r) =>
    [
      esc(r.title),
      esc(r.readinessCategory || r.type),
      esc(r.honestLabel || r.type),
      esc(r.verificationStatus || 'self-reported'),
      esc(r.organizer),
      esc(r.date),
      esc(r.contribution),
      esc(r.evidenceKind),
      esc(r.evidenceUrl || r.fileName),
      esc(r.needsVerificationNote),
    ].join(',')
  );
  const dateStr = getISTDateString();
  downloadFile([headers.join(','), ...rows].join('\n'), `asaa-achievement-register-${dateStr}.csv`, 'text/csv;charset=utf-8');
}

export function exportPortfolioMarkdown(state: AppState): void {
  const prefs = state.preferences;
  const records = state.scholarships?.records ?? [];
  const projects = state.projects;
  const lines = [
    `# ${prefs.name} — Verified Academic & Project Portfolio`,
    '',
    `- **Class:** ${prefs.currentClass || 'Not specified'}`,
    `- **School:** ${prefs.schoolName || 'Not specified'}`,
    `- **Class 10 Percentage:** ${prefs.class10Percentage || 'Not recorded'}`,
    `- **Target:** ${prefs.targetPercentage || 'Not specified'}`,
    `- **Goal:** ${prefs.academicGoals || 'Not specified'}`,
    `- **Exported:** ${getISTDateString()}`,
    '',
    '## Projects',
    ...projects.flatMap((p) => [
      `### ${p.name}${p.projectTier ? ` (${p.projectTier})` : ''}`,
      p.objective ? p.objective : '',
      p.componentsAndTools ? `- **Stack / Components:** ${p.componentsAndTools}` : '',
      p.accuracyLimitations ? `- **Accuracy / Limitations:** ${p.accuracyLimitations}` : '',
      p.githubUrl ? `- **GitHub:** ${p.githubUrl}` : '',
      p.demoVideoUrl ? `- **Demo Video:** ${p.demoVideoUrl}` : '',
      p.exhibitionStatus ? `- **Exhibition Status:** ${p.exhibitionStatus}` : '',
      '',
    ]),
    '## Achievement & Evidence Register (Honest Verification Status)',
    ...records.map(
      (r) =>
        `- **${r.title}** (${r.honestLabel || r.type}) — *${r.verificationStatus || 'self-reported'}* | ${r.organizer || 'Organizer TBD'} | ${r.date}${r.contribution ? ` — ${r.contribution}` : ''}`
    ),
    '',
    '> Note: Self-reported records must not be claimed as verified awards until official evidence is attached.',
  ];
  const dateStr = getISTDateString();
  downloadFile(lines.join('\n'), `asaa-portfolio-${dateStr}.md`, 'text/markdown;charset=utf-8');
}
