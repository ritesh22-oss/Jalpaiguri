import React, { useState } from 'react';
import {
  X,
  Image,
  Film,
  BarChart2,
  Lock,
  Sparkles,
  Loader2,
  AlertCircle
} from 'lucide-react';
import {
  COMMUNITY_CATEGORIES,
  CommunityCategory,
  CommunityGifItem,
  CommunityPoll,
  CommunityPost
} from '../../types/community';
import { communityService } from '../../services/communityService';
import { GifPickerModal } from './GifPickerModal';

interface PostComposerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPostPublished: (post: CommunityPost) => void;
  currentUsername: string;
}

export const PostComposerModal: React.FC<PostComposerModalProps> = ({
  isOpen,
  onClose,
  onPostPublished,
  currentUsername
}) => {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<CommunityCategory>('General Discussion');
  const [imageUrl, setImageUrl] = useState('');
  const [selectedGif, setSelectedGif] = useState<CommunityGifItem | null>(null);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [showImageInput, setShowImageInput] = useState(false);
  const [showPollBuilder, setShowPollBuilder] = useState(false);

  // Poll state
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);

  const [isPublishing, setIsPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleAddPollOption = () => {
    if (pollOptions.length < 4) {
      setPollOptions([...pollOptions, '']);
    }
  };

  const handleUpdatePollOption = (idx: number, val: string) => {
    const updated = [...pollOptions];
    updated[idx] = val;
    setPollOptions(updated);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || title.trim().length < 5) {
      setErrorMsg('Title must be at least 5 characters long.');
      return;
    }

    setIsPublishing(true);
    setErrorMsg(null);

    let pollData: CommunityPoll | undefined = undefined;
    if (showPollBuilder && pollQuestion.trim()) {
      const validOpts = pollOptions.filter((o) => o.trim().length > 0);
      if (validOpts.length >= 2) {
        pollData = {
          question: pollQuestion.trim(),
          options: validOpts.map((text, i) => ({
            id: `opt-${i + 1}`,
            text: text.trim(),
            votes: 0
          })),
          totalVotes: 0
        };
      }
    }

    const res = await communityService.createPost({
      title: title.trim(),
      content: content.trim(),
      category,
      imageUrl: imageUrl.trim() || undefined,
      gifUrl: selectedGif?.url || undefined,
      poll: pollData
    });

    setIsPublishing(false);

    if (res.success && res.post) {
      onPostPublished(res.post);
      onClose();
      // Reset form
      setTitle('');
      setContent('');
      setImageUrl('');
      setSelectedGif(null);
      setShowPollBuilder(false);
    } else {
      setErrorMsg(res.error || 'Failed to publish discussion. Please check guidelines.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div className="relative w-full max-w-xl bg-white dark:bg-[#0F172A] rounded-3xl shadow-2xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
              Start a Conversation
            </h2>
            <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full">
              <Lock className="w-3 h-3" />
              <span>@{currentUsername}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handlePublish} className="flex-1 overflow-y-auto py-3 space-y-4">
          {/* Privacy reassurance badge */}
          <div className="p-3 bg-sky-50 dark:bg-sky-950/40 border border-sky-100 dark:border-sky-900/40 rounded-xl text-xs text-sky-800 dark:text-sky-300 flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#007AFF] shrink-0" />
            <span>
              Your real name, phone and email remain private. Only <strong>@{currentUsername}</strong> will be displayed.
            </span>
          </div>

          {/* Category Selector */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Select Topic
            </label>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none select-none">
              {COMMUNITY_CATEGORIES.map((cat) => {
                const isSelected = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`shrink-0 px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#007AFF] text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Title Input */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What improvements would you like to see in Jalpaiguri?"
              maxLength={150}
              required
              className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#007AFF]"
            />
          </div>

          {/* Description / Content Input */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Description (Optional)
            </label>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Share context, thoughts, or ask questions for the community..."
              rows={4}
              maxLength={2000}
              className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#007AFF] resize-none"
            />
          </div>

          {/* Attachments Preview */}
          {selectedGif && (
            <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 max-h-48">
              <img
                src={selectedGif.url}
                alt={selectedGif.title}
                className="w-full h-44 object-cover object-center"
              />
              <button
                type="button"
                onClick={() => setSelectedGif(null)}
                className="absolute top-2 right-2 p-1 rounded-full bg-black/70 text-white hover:bg-black cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Image URL Input Preview */}
          {showImageInput && (
            <div className="space-y-1.5 p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-slate-800">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                Photo URL
              </label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://example.com/jalpaiguri-photo.jpg"
                  className="flex-1 px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    setShowImageInput(false);
                    setImageUrl('');
                  }}
                  className="px-2.5 py-1 text-xs text-slate-500 hover:text-slate-700"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Poll Builder View */}
          {showPollBuilder && (
            <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Community Poll
                </span>
                <button
                  type="button"
                  onClick={() => setShowPollBuilder(false)}
                  className="text-[11px] text-slate-400 hover:text-slate-600"
                >
                  Remove
                </button>
              </div>
              <input
                type="text"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder="Poll question (e.g., Should DBC Road have more trees?)"
                className="w-full px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold"
              />
              <div className="space-y-1.5 pt-1">
                {pollOptions.map((opt, i) => (
                  <input
                    key={i}
                    type="text"
                    value={opt}
                    onChange={(e) => handleUpdatePollOption(i, e.target.value)}
                    placeholder={`Option ${i + 1}`}
                    className="w-full px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                  />
                ))}
              </div>
              {pollOptions.length < 4 && (
                <button
                  type="button"
                  onClick={handleAddPollOption}
                  className="text-xs text-[#007AFF] font-bold hover:underline cursor-pointer"
                >
                  + Add another option
                </button>
              )}
            </div>
          )}

          {/* Attachment Action Buttons */}
          <div className="flex items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowGifPicker(true)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
            >
              <Film className="w-3.5 h-3.5 text-purple-500" />
              <span>GIF</span>
            </button>

            <button
              type="button"
              onClick={() => setShowImageInput(!showImageInput)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
            >
              <Image className="w-3.5 h-3.5 text-sky-500" />
              <span>Photo</span>
            </button>

            <button
              type="button"
              onClick={() => setShowPollBuilder(!showPollBuilder)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
            >
              <BarChart2 className="w-3.5 h-3.5 text-emerald-500" />
              <span>Poll</span>
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-xs text-rose-700 dark:text-rose-300 font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Submit */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={isPublishing || !title.trim() || title.trim().length < 5}
              className="w-full py-3.5 px-4 bg-[#007AFF] hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm rounded-2xl shadow-md shadow-blue-500/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {isPublishing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Publishing discussion...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Publish to Jalpaiguri</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* GIF Picker Modal */}
        <GifPickerModal
          isOpen={showGifPicker}
          onClose={() => setShowGifPicker(false)}
          onSelectGif={(gif) => setSelectedGif(gif)}
        />
      </div>
    </div>
  );
};
