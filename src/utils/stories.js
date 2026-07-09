const stories = [];
const categories = ['petualangan', 'pahlawan', 'fantasi', 'fable'];

const coverPools = {
  petualangan: [
    'https://images.unsplash.com/photo-1534447677768-be436bb09401?q=80&w=500&auto=format&fit=crop', // Space Adventure
    'https://images.unsplash.com/photo-1501854140801-50d01698950b?q=80&w=500&auto=format&fit=crop', // Jungle exploration
    'https://images.unsplash.com/photo-1473448912268-2022ce9509d8?q=80&w=500&auto=format&fit=crop', // Magical forest adventure
    'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?q=80&w=500&auto=format&fit=crop'  // Colorful abstract illustration
  ],
  pahlawan: [
    'https://images.unsplash.com/photo-1560942485-b2a11cc13456?q=80&w=500&auto=format&fit=crop', // Superhero Boy Avatar
    'https://images.unsplash.com/photo-1608889175250-c3b0c1667d3a?q=80&w=500&auto=format&fit=crop', // Superhero Mask
    'https://images.unsplash.com/photo-1569003339405-ea396a5a8a90?q=80&w=500&auto=format&fit=crop', // Comic book hero
    'https://images.unsplash.com/photo-1509114397022-ed747cca3f65?q=80&w=500&auto=format&fit=crop'  // Glowing magical castle/power
  ],
  fantasi: [
    'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?q=80&w=500&auto=format&fit=crop', // Fairy tale castle
    'https://images.unsplash.com/photo-1532767153582-b1a0e5145009?q=80&w=500&auto=format&fit=crop', // Moon & stars watercolor painting
    'https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?q=80&w=500&auto=format&fit=crop', // Mystical fairytale woods
    'https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?q=80&w=500&auto=format&fit=crop'  // Dream-like illustration art
  ],
  fable: [
    'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?q=80&w=500&auto=format&fit=crop', // Watercolor fox
    'https://images.unsplash.com/photo-1589656966895-2f33e7653819?q=80&w=500&auto=format&fit=crop', // Cute polar bear
    'https://images.unsplash.com/photo-1504006833117-8886a355efbf?q=80&w=500&auto=format&fit=crop', // Watercolor owl/squirrel
    'https://images.unsplash.com/photo-1506744038136-46273834b3fb?q=80&w=500&auto=format&fit=crop'  // Deer in forest landscape
  ]
};

let storyIdCounter = 1;

for (const category of categories) {
  // Buat 12-13 cerita per kategori, agar total 50 cerita
  // Kita buat 50 cerita total, 12 untuk 3 kategori pertama, 14 untuk yang terakhir
  const count = category === 'fable' ? 14 : 12;
  const pool = coverPools[category] || coverPools.petualangan;
  
  for (let i = 1; i <= count; i++) {
    const coverUrl = pool[(i - 1) % pool.length];
    stories.push({
      id: `story_${storyIdCounter}`,
      title: `Cerita ${category.charAt(0).toUpperCase() + category.slice(1)} ${i}`,
      description: `Ini adalah petualangan seru ke-${i} dari kategori ${category}. Anak akan diajak menyelami cerita sepanjang 10 halaman yang penuh nilai moral dan kegembiraan.`,
      categoryId: category,
      pages: 10,
      cover_image_url: coverUrl
    });
    storyIdCounter++;
  }
}

module.exports = stories;
