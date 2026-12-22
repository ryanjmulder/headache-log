export const BUILT_IN_OPTIONS = {
  locations: [
    'Forehead',
    'Left temple',
    'Right temple',
    'Behind the eyes',
    'Top of head',
    'Back of head',
    'Neck',
    'Whole head',
  ],
  medications: [
    'Ibuprofen (Advil)',
    'Acetaminophen (Tylenol)',
    'Excedrin',
    'Naproxen (Aleve)',
    'Sumatriptan (Imitrex)',
  ],
  causes: ['Fatigue', 'Dehydrated', 'Stress'],
  symptoms: ['Light sensitivity', 'Nausea'],
};

export const OPTION_GROUPS = Object.keys(BUILT_IN_OPTIONS);

export const PAIN_LEVELS = {
  mild: 'Mild',
  medium: 'Medium',
  severe: 'Severe',
};
