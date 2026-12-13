// The demo dataset as plain data: 30 staff, 10 rooms, 8 exam sessions over 4 days and
// unavailability in all three shapes. Loaded by seed-demo.ts; the shortage list by demo-shortage.ts.
// Chosen so a generate fills every seat while unavailability and duty limits decide who gets what.

export type DemoStaff = {
  code: string;
  name: string;
  designation: string;
  department: string;
  maxDuties?: number;
  maxPerDay?: number;
  active?: boolean;
};

export type DemoRoom = { name: string; type: 'CLASSROOM' | 'LAB' | 'SYNDICATE'; capacity: number };

export type DemoPaper = {
  room: string;
  courseCode: string;
  courseTitle: string;
  requiredOverride?: number;
};

/** Times are "HH:MM" here for readability; the seed turns them into minutes from midnight. */
export type DemoSession = {
  label: string;
  date: string;
  start: string;
  end: string;
  standbyCount: number;
  papers: DemoPaper[];
};

/** The three ways a coordinator can enter unavailability in the staff screen. */
export type DemoUnavailability =
  | { code: string; shape: 'wholeDay'; date: string; note: string }
  | { code: string; shape: 'range'; date: string; start: string; end: string; note: string }
  | { code: string; shape: 'session'; session: string; note: string };

const SE = 'Software Engineering';
const CS = 'Computer Science';

export const demoStaff: DemoStaff[] = [
  {
    code: 'T-001',
    name: 'Dr. Ayesha Siddiqui',
    designation: 'Professor (HOD)',
    department: SE,
    maxDuties: 2,
  },
  { code: 'T-002', name: 'Mr. Bilal Ahmed', designation: 'Assistant Professor', department: SE },
  { code: 'T-003', name: 'Ms. Sana Tariq', designation: 'Lecturer', department: SE },
  { code: 'T-004', name: 'Mr. Usman Raza', designation: 'Lecturer', department: CS, maxPerDay: 1 },
  { code: 'T-005', name: 'Ms. Hira Khan', designation: 'Junior Lecturer', department: SE },
  {
    code: 'T-006',
    name: 'Dr. Imran Qureshi',
    designation: 'Associate Professor',
    department: CS,
    maxDuties: 4,
  },
  { code: 'T-007', name: 'Ms. Maryam Javed', designation: 'Lecturer', department: CS },
  { code: 'T-008', name: 'Engr. Faisal Mehmood', designation: 'Lecturer', department: SE },
  { code: 'T-009', name: 'Ms. Rabia Saleem', designation: 'Senior Lecturer', department: CS },
  {
    code: 'T-010',
    name: 'Mr. Hamza Sheikh',
    designation: 'Junior Lecturer',
    department: CS,
    maxPerDay: 1,
  },
  { code: 'T-011', name: 'Dr. Nadia Hussain', designation: 'Assistant Professor', department: SE },
  { code: 'T-012', name: 'Mr. Kashif Abbasi', designation: 'Lecturer', department: CS },
  { code: 'T-013', name: 'Ms. Zainab Akhtar', designation: 'Lecturer', department: SE },
  {
    code: 'T-014',
    name: 'Mr. Adeel Malik',
    designation: 'Senior Lecturer',
    department: SE,
    maxDuties: 4,
  },
  { code: 'T-015', name: 'Ms. Fatima Naqvi', designation: 'Junior Lecturer', department: CS },
  { code: 'T-016', name: 'Mr. Shahid Iqbal', designation: 'Lecturer', department: CS },
  {
    code: 'T-017',
    name: 'Dr. Saima Baig',
    designation: 'Associate Professor',
    department: SE,
    maxDuties: 4,
  },
  { code: 'T-018', name: 'Mr. Waqas Butt', designation: 'Lab Engineer', department: CS },
  { code: 'T-019', name: 'Ms. Amna Farooq', designation: 'Lecturer', department: SE, maxPerDay: 1 },
  { code: 'T-020', name: 'Mr. Junaid Shah', designation: 'Lecturer', department: CS },
  { code: 'T-021', name: 'Ms. Mehwish Rizvi', designation: 'Junior Lecturer', department: SE },
  { code: 'T-022', name: 'Engr. Asad Ullah Khan', designation: 'Lab Engineer', department: SE },
  {
    code: 'T-023',
    name: 'Dr. Tahir Mahmood',
    designation: 'Professor',
    department: CS,
    maxDuties: 4,
  },
  { code: 'T-024', name: 'Ms. Iqra Zafar', designation: 'Lecturer', department: CS },
  { code: 'T-025', name: 'Mr. Noman Ansari', designation: 'Senior Lecturer', department: CS },
  { code: 'T-026', name: 'Ms. Sidra Hashmi', designation: 'Junior Lecturer', department: CS },
  { code: 'T-027', name: 'Mr. Owais Chaudhry', designation: 'Lecturer', department: SE },
  { code: 'T-028', name: 'Ms. Kiran Shahzad', designation: 'Lab Engineer', department: CS },
  {
    code: 'T-029',
    name: 'Mr. Arif Jamil',
    designation: 'Assistant Professor',
    department: SE,
    active: false,
  },
  { code: 'T-030', name: 'Ms. Nida Aslam', designation: 'Lecturer', department: CS, active: false },
];

export const demoRooms: DemoRoom[] = [
  { name: 'Room 101', type: 'CLASSROOM', capacity: 40 },
  { name: 'Room 102', type: 'CLASSROOM', capacity: 40 },
  { name: 'Room 103', type: 'CLASSROOM', capacity: 40 },
  { name: 'Room 104', type: 'CLASSROOM', capacity: 35 },
  { name: 'Room 105', type: 'CLASSROOM', capacity: 35 },
  { name: 'Room 106', type: 'CLASSROOM', capacity: 30 },
  { name: 'Computer Lab 1', type: 'LAB', capacity: 30 },
  { name: 'Computer Lab 2', type: 'LAB', capacity: 30 },
  { name: 'Syndicate Room A', type: 'SYNDICATE', capacity: 25 },
  { name: 'Syndicate Room B', type: 'SYNDICATE', capacity: 60 },
];

export const demoSessions: DemoSession[] = [
  {
    label: 'Day 1 Morning',
    date: '2027-01-11',
    start: '09:00',
    end: '11:00',
    standbyCount: 2,
    papers: [
      { room: 'Room 101', courseCode: 'SEN-311', courseTitle: 'Software Construction' },
      { room: 'Room 102', courseCode: 'CSC-221', courseTitle: 'Design and Analysis of Algorithms' },
      { room: 'Room 103', courseCode: 'MTH-104', courseTitle: 'Linear Algebra' },
      { room: 'Computer Lab 1', courseCode: 'CSL-220', courseTitle: 'Database Systems Lab' },
      {
        room: 'Syndicate Room A',
        courseCode: 'SEN-320',
        courseTitle: 'Software Quality Engineering',
      },
    ],
  },
  {
    label: 'Day 1 Afternoon',
    date: '2027-01-11',
    start: '13:00',
    end: '15:00',
    standbyCount: 1,
    papers: [
      { room: 'Room 101', courseCode: 'CSC-301', courseTitle: 'Operating Systems' },
      { room: 'Room 104', courseCode: 'HUM-110', courseTitle: 'Islamic Studies' },
      { room: 'Computer Lab 2', courseCode: 'CSL-301', courseTitle: 'Operating Systems Lab' },
      // Large combined paper for two sections, so it needs one more invigilator than the room type gives.
      {
        room: 'Syndicate Room B',
        courseCode: 'SEN-310',
        courseTitle: 'Software Requirements Engineering',
        requiredOverride: 3,
      },
    ],
  },
  {
    label: 'Day 2 Long paper',
    date: '2027-01-12',
    start: '09:00',
    end: '12:00',
    standbyCount: 2,
    papers: [
      { room: 'Room 101', courseCode: 'SEN-300', courseTitle: 'Software Design and Architecture' },
      { room: 'Room 102', courseCode: 'CSC-210', courseTitle: 'Computer Networks' },
      { room: 'Room 103', courseCode: 'ENG-201', courseTitle: 'Technical Writing' },
      { room: 'Computer Lab 1', courseCode: 'CSL-210', courseTitle: 'Computer Networks Lab' },
      { room: 'Syndicate Room A', courseCode: 'SEN-330', courseTitle: 'Formal Methods' },
    ],
  },
  {
    // Starts 30 minutes before the long paper ends, so nobody may hold both (V2).
    label: 'Day 2 Midday',
    date: '2027-01-12',
    start: '11:30',
    end: '13:30',
    standbyCount: 1,
    papers: [
      { room: 'Room 104', courseCode: 'MTH-201', courseTitle: 'Probability and Statistics' },
      { room: 'Room 105', courseCode: 'CSC-110', courseTitle: 'Programming Fundamentals' },
      { room: 'Room 106', courseCode: 'GSC-101', courseTitle: 'Applied Physics' },
      {
        room: 'Computer Lab 2',
        courseCode: 'CSL-110',
        courseTitle: 'Programming Fundamentals Lab',
      },
    ],
  },
  {
    label: 'Day 3 Morning',
    date: '2027-01-13',
    start: '09:00',
    end: '11:00',
    standbyCount: 1,
    papers: [
      { room: 'Room 101', courseCode: 'SEN-250', courseTitle: 'Human Computer Interaction' },
      { room: 'Room 102', courseCode: 'CSC-320', courseTitle: 'Artificial Intelligence' },
      { room: 'Computer Lab 1', courseCode: 'CSL-320', courseTitle: 'Artificial Intelligence Lab' },
      {
        room: 'Syndicate Room A',
        courseCode: 'SEN-410',
        courseTitle: 'Software Project Management',
      },
    ],
  },
  {
    label: 'Day 3 Afternoon',
    date: '2027-01-13',
    start: '13:00',
    end: '15:00',
    standbyCount: 1,
    papers: [
      { room: 'Room 103', courseCode: 'CSC-330', courseTitle: 'Compiler Construction' },
      { room: 'Room 104', courseCode: 'SEN-260', courseTitle: 'Web Engineering' },
      { room: 'Room 105', courseCode: 'MGT-201', courseTitle: 'Entrepreneurship' },
      { room: 'Syndicate Room B', courseCode: 'CSC-340', courseTitle: 'Information Security' },
    ],
  },
  {
    label: 'Day 4 Morning',
    date: '2027-01-14',
    start: '09:00',
    end: '11:00',
    standbyCount: 2,
    papers: [
      { room: 'Room 101', courseCode: 'SEN-220', courseTitle: 'Software Engineering Economics' },
      { room: 'Room 102', courseCode: 'CSC-230', courseTitle: 'Theory of Automata' },
      { room: 'Room 103', courseCode: 'MTH-301', courseTitle: 'Numerical Computing' },
      { room: 'Room 104', courseCode: 'HUM-210', courseTitle: 'Pakistan Studies' },
      { room: 'Computer Lab 1', courseCode: 'CSL-230', courseTitle: 'Data Structures Lab' },
    ],
  },
  {
    // Starts exactly when the morning paper ends: back-to-back duties are allowed.
    label: 'Day 4 Midday',
    date: '2027-01-14',
    start: '11:00',
    end: '13:00',
    standbyCount: 1,
    papers: [
      { room: 'Room 105', courseCode: 'CSC-240', courseTitle: 'Computer Organization' },
      { room: 'Room 106', courseCode: 'SEN-240', courseTitle: 'Software Testing' },
      { room: 'Computer Lab 2', courseCode: 'CSL-240', courseTitle: 'Computer Organization Lab' },
      { room: 'Syndicate Room B', courseCode: 'SEN-450', courseTitle: 'Cloud Computing' },
    ],
  },
];

export const demoUnavailability: DemoUnavailability[] = [
  { code: 'T-003', shape: 'wholeDay', date: '2027-01-11', note: 'Family wedding' },
  { code: 'T-025', shape: 'wholeDay', date: '2027-01-11', note: 'Medical appointment' },
  { code: 'T-012', shape: 'wholeDay', date: '2027-01-12', note: 'Conference at NED University' },
  { code: 'T-020', shape: 'wholeDay', date: '2027-01-14', note: 'On leave' },
  // One hour only: blocks the Day 3 morning paper (09:00-11:00) but not the afternoon.
  {
    code: 'T-007',
    shape: 'range',
    date: '2027-01-13',
    start: '10:00',
    end: '11:00',
    note: 'Board of Studies meeting',
  },
  { code: 'T-001', shape: 'session', session: 'Day 1 Afternoon', note: 'Teaching a make-up class' },
  { code: 'T-009', shape: 'session', session: 'Day 2 Long paper', note: 'Thesis defence panel' },
  { code: 'T-022', shape: 'session', session: 'Day 3 Morning', note: 'Lab maintenance duty' },
  { code: 'T-016', shape: 'session', session: 'Day 4 Midday', note: 'Admissions interviews' },
];

/**
 * The shortage add-on (V4): a university event on Day 4 takes 20 more staff away for the day.
 * Left free on Day 4: T-001 (already at 2 total), T-002, T-004 and T-010 (1 per day), T-005,
 * T-019 (1 per day) and T-023. Together they can cover at most 9 of Day 4's 12 seats.
 */
export const shortageDate = '2027-01-14';
export const shortageNote = 'University convocation duty';
export const shortageCodes: string[] = [
  'T-003',
  'T-006',
  'T-007',
  'T-008',
  'T-009',
  'T-011',
  'T-012',
  'T-013',
  'T-014',
  'T-015',
  'T-016',
  'T-017',
  'T-018',
  'T-021',
  'T-022',
  'T-024',
  'T-025',
  'T-026',
  'T-027',
  'T-028',
];
