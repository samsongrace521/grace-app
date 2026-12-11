// Site-wide settings.
//
// YOUTUBE_API_KEY lets the top box search YouTube by song name. It is a
// browser key, so it is visible to anyone who opens the page: in Google Cloud,
// restrict it to your site (Application restrictions → Websites, e.g.
// https://samsongrace521.github.io/*) and to "YouTube Data API v3" only.
// The YouTube API is free with a daily quota and never bills you, so the worst
// misuse can do is use up the day's searches.
//
// Leave it empty to have each visitor enter their own key in the page instead
// (stored only in that browser).
export const YOUTUBE_API_KEY = 'AIzaSyBRqABnktdkdiIsvbEmiQDjHuYn5J3faWY';
