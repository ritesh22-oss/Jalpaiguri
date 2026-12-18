/** Keep OTP error text bilingual without displaying raw Firebase exceptions. */
export function phoneMessage(message: string | undefined, bengali: boolean): string {
  if (!bengali) return message || 'Phone verification failed. Please try again.';
  const text = message || '';
  if (/[\u0980-\u09FF]/.test(text)) return text;
  if (/incorrect|invalid-verification|6-digit code/i.test(text)) return 'ভুল কোড। এসএমএসের ৬-সংখ্যার কোডটি লিখে আবার চেষ্টা করুন।';
  if (/expired|new code/i.test(text)) return 'কোডের মেয়াদ শেষ হয়েছে। নতুন কোডের অনুরোধ করুন।';
  if (/60 seconds/i.test(text)) return 'নতুন কোডের জন্য ৬০ সেকেন্ড অপেক্ষা করুন।';
  if (/too many|quota|wait before/i.test(text)) return 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।';
  if (/network|internet|connection/i.test(text)) return 'সংযোগ ব্যর্থ হয়েছে। ইন্টারনেট সংযোগ পরীক্ষা করুন।';
  if (/mobile number/i.test(text)) return '৬, ৭, ৮ বা ৯ দিয়ে শুরু হওয়া সঠিক ভারতীয় মোবাইল নম্বর লিখুন।';
  if (/security verification/i.test(text)) return 'নিরাপত্তা যাচাই ব্যর্থ হয়েছে। আবার চেষ্টা করুন।';
  if (/timed out/i.test(text)) return 'যাচাইয়ের সময় শেষ হয়েছে। আবার চেষ্টা করুন।';
  if (/domain|configuration|Console|backend|unavailable|Origin/i.test(text)) return 'যাচাইকরণ পরিষেবা উপলব্ধ নেই। কিছুক্ষণ পরে চেষ্টা করুন।';
  return 'ফোন যাচাই ব্যর্থ হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
}
