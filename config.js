// ===== এই ফাইলটাই আপনি বদলাবেন =====
window.APP_CONFIG = {
  // Apps Script → Deploy → Web app → URL (শেষে /exec)
  API_URL: 'https://script.google.com/macros/s/AKfycbz0gTTLEHE-dkMhgP1uLm6sVuprQPGyC_GXJEKbVnGZw45db5rDiAM4y1NilaWtBTSf/exec',

  GROUPS: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],

  // মন্তব্য ঘরের রেফারেন্স। DEFAULT_REFERENCE আগে থেকেই বাছাই থাকে।
  REFERENCES: ['হল রেফ.', 'জোন রেফ.', 'হল ডে'],
  DEFAULT_REFERENCE: 'হল রেফ.',

  // অনুষদ/ইনস্টিটিউট এবং কত লেভেল (levels), শেষ লেভেলে কয়টা সেমিস্টার (lastSems, না দিলে ২টা)।
  // লেভেল ড্রপডাউন এখান থেকেই তৈরি হয়।
  FACULTIES: [
    { name: 'কৃষি', levels: 4 },
    { name: 'কৃষি প্রকৌ.', levels: 4 },
    { name: 'কৃষি অর্থনীতি', levels: 4 },
    { name: 'পশুপালন', levels: 5, lastSems: 1 },     // ৫ম লেভেলে শুধু সেমিস্টার ১ (নিশ্চিত না — ভুল হলে বদলান)
    { name: 'ভেটেরিনারি', levels: 5 },
    { name: 'মৎস্যবিজ্ঞান', levels: 4 },
    { name: 'ফুড সেফটি', levels: 4 },               // ইনস্টিটিউট
  ],
  EXTRA_LEVELS: ['এম.এস'],                             // লেভেলের ড্রপডাউনে বাড়তি অপশন

  // রুম: ব্লক ও প্রতি তলার রুমের পরিসর (প্রতি ব্লকে ৪ তলা × ১৯ রুম)
  BLOCKS: ['ক', 'খ'],
  ROOM_RANGES: [[101, 119], [220, 238], [339, 357], [458, 476]],

  // রক্তদানের কারণ (ড্রপডাউনে; "অন্য…" বাছলে নিজে লেখা যায়)
  PURPOSES: ['অপারেশন', 'থ্যালাসেমিয়া', 'রক্তশূন্যতা', 'ডায়ালাইসিস', 'ক্যান্সার', 'দুর্ঘটনা', 'সিজার'],
  DEFAULT_PURPOSE: 'অপারেশন',

  // "ডোনার নিজে" বাছলে মেসেজ/শীটে যা লেখা হবে
  SELF_MANAGER: 'ডোনার নিজে',
  SELF_MEDIUM: 'নিজ',

  // Messenger গ্রুপ। একাধিক হল দিলে এন্ট্রিতে বাছাইয়ের ঘর আসবে।
  // link: গ্রুপের লিংক। ফোনে কাজ না করলে গ্রুপের Invite link (https://m.me/j/…) চেষ্টা করুন।
  // appLink: Messenger অ্যাপ সরাসরি খোলার লিংক (সাধারণত বদলানো লাগে না)
  HALLS: [
    { name: 'মাওলানা ভাসানী হল', link: 'https://m.messenger.com/t/1094651846968542', appLink: 'https://m.me/j/1F-qQgK-iJwKJcrl/?send_source=gc%3Acopy_invite_link_t' },
  ],

  // Messenger-এ যে মেসেজ যাবে। ব্যবহারযোগ্য:
  // {date} {name} {phone} {group} {faculty} {level} {medium} {manager} {purpose} {room} {comment} {hall}
  MESSAGE_TEMPLATE: [
    'তারিখ: {date}',
    'রক্তদাতা: {name}',
    'মোবাইল: {phone}',
    'রক্তের গ্রুপ: {group}',
    'অনুষদ: {faculty}',
    'লেভেল: {level}',
    'মাধ্যম: {medium}',
    'ম্যানেজ: {manager}',
    'রক্তদানের কারন: {purpose}',
    'রুম নং: {room}',
    'মন্তব্য: {comment}',
  ].join('\n'),
};
