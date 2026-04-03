// ⚠ Free-tier key — 1,000 records/day cap, no billing card on file.
// For production, proxy through a serverless function (Vercel/Netlify).
const API_KEY = 'NZ7QAFS2NUE4RKKZBNNBHCEQ8';

export async function fetchWeatherData(city) {
  // Calculate date for ~3 years ago
  const today = new Date();
  const threeYearsAgo = new Date();
  threeYearsAgo.setFullYear(today.getFullYear() - 3);

  const startDate = threeYearsAgo.toISOString().split('T')[0];
  
  const url = `https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline/${encodeURIComponent(city)}/${startDate}/today?unitGroup=metric&elements=datetime,temp,precip,humidity,windspeed,pressure&include=days&key=${API_KEY}&contentType=json`;

  const response = await fetch(url);
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error("Invalid API Key or unauthorized.");
    }
    throw new Error(`Failed to fetch data for ${city}. Is the city name valid?`);
  }

  const data = await response.json();
  
  // Normalize data
  if (!data || !data.days || data.days.length === 0) {
    throw new Error("No data returned for this location.");
  }

  // The last entry typically represents today's live/forecast reading
  // the Visual Crossing API provides "days" array
  const normalizedData = data.days.map(day => ({
    datetime: day.datetime,
    temp: parseFloat(day.temp) || 0,
    precip: parseFloat(day.precip) || 0,
    humidity: parseFloat(day.humidity) || 0,
    windspeed: parseFloat(day.windspeed) || 0,
    pressure: parseFloat(day.pressure) || 0
  }));

  // Sort by datetime just in case
  normalizedData.sort((a, b) => new Date(a.datetime) - new Date(b.datetime));

  return normalizedData;
}
