/**
 * Slovak live TV catalog.
 *
 * Only playable mirrors are listed: every URL below returned a valid HLS
 * playlist during the 2026-11-21 probe. Sources are discovered through the
 * GradeTV public API (country=SK) and can be refreshed with:
 *
 *   npm run streams:refresh -- --country=SK
 */

const SK_CATEGORIES = [
  {
    id: 'sk-live-hlavne',
    name: '🇸🇰 Szlovák TV: Főadók',
    type: 'movie',
    category: 'tv',
    description: 'Szlovák közszolgálati és kereskedelmi főadók: Jednotka, :24, Markíza, TA3, TV Lux, TV8, TV9, Senzi, stb.',
    defaultEnabled: true,
    count: 10
  },
  {
    id: 'sk-live-sport',
    name: '🇸🇰 Szlovák TV: Sport',
    type: 'movie',
    category: 'tv',
    description: 'Szlovák sportcsatornák: Arena Sport 1-2, STVR Šport.',
    defaultEnabled: true,
    count: 3
  },
  {
    id: 'sk-live-film',
    name: '🇸🇰 Szlovák TV: Film · Gyerek · Szórakozás',
    type: 'movie',
    category: 'tv',
    description: 'Prima SK csatornák, ducktv gyerekcsatornák, LifeTv, Turbo TV.',
    defaultEnabled: true,
    count: 8
  },
  {
    id: 'sk-live-helyi',
    name: '🇸🇰 Szlovák TV: Helyi & Regionális',
    type: 'movie',
    category: 'tv',
    description: 'Szlovák regionális televíziók: TV Central, TV Panorama, MTR.',
    defaultEnabled: true,
    count: 3
  }
];

const SK_CHANNELS = [
  {
    id: 'onlinestream-live-sk-jednotka',
    channelId: 'sk-jednotka',
    epgId: 'Jednotka.HD.sk',
    sourceId: 'Jednotka.sk',
    name: 'Jednotka',
    category: 'sk-live-hlavne',
    type: 'movie',
    year: 'ÉLŐ • Szlovák adó',
    releaseInfo: 'ÉLŐ • Szlovák adó',
    description: 'Szlovákia közszolgálati főadója: hírek, hazai sorozatok, filmek és show-műsorok.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/Jednotka.sk%3ASD%3Ahb21e051cc8bccc9157ac89c92e905bc3.m3u8',
        host: 'm3m8.gradetv.net',
        features: 'SD',
        playerUrl: 'https://gradetv.net/?q=Jednotka',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/Jednotka.sk%3ASD%3Ahb21e051cc8bccc9157ac89c92e905bc3.m3u8'
      },
      {
        sub_idx: 2,
        url: 'http://88.212.15.50/live/test_jednotka_25p/playlist.m3u8',
        host: '88.212.15.50',
        features: 'SD',
        playerUrl: 'https://gradetv.net/?q=Jednotka',
        onlineUrl: 'http://88.212.15.50/live/test_jednotka_25p/playlist.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-jednotka',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-stvr-24',
    channelId: 'sk-stvr-24',
    epgId: ':24.HD.sk',
    sourceId: '24.sk',
    name: 'STVR :24',
    category: 'sk-live-hlavne',
    type: 'movie',
    year: 'ÉLŐ • 1080p',
    releaseInfo: 'ÉLŐ • 1080p',
    description: 'Az STVR 24 órás hír- és közéleti csatornája.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/24.sk%3ASD%3Ah883101a4a4e1135611997789650bcaf3.m3u8',
        host: 'm3m8.gradetv.net',
        features: '1080p',
        playerUrl: 'https://gradetv.net/?q=STVR :24',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/24.sk%3ASD%3Ah883101a4a4e1135611997789650bcaf3.m3u8'
      },
      {
        sub_idx: 2,
        url: 'http://88.212.15.50/live/test_trojka_25p/playlist.m3u8',
        host: '88.212.15.50',
        features: '1080p',
        playerUrl: 'https://gradetv.net/?q=STVR :24',
        onlineUrl: 'http://88.212.15.50/live/test_trojka_25p/playlist.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-stvr-24',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-markiza',
    channelId: 'sk-markiza',
    epgId: 'Markíza.HD.sk',
    sourceId: 'Markiza.sk',
    name: 'Markíza',
    category: 'sk-live-hlavne',
    type: 'movie',
    year: 'ÉLŐ • Szlovák adó',
    releaseInfo: 'ÉLŐ • Szlovák adó',
    description: 'Szlovákia vezető kereskedelmi tévéje: hírek, sorozatok, show-k és filmek.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://cdnsk003.panaccess.com/local/Markiza/index.m3u8',
        host: 'cdnsk003.panaccess.com',
        features: 'SD',
        playerUrl: 'https://gradetv.net/?q=Markíza',
        onlineUrl: 'https://cdnsk003.panaccess.com/local/Markiza/index.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-markiza',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-markiza-plus1',
    channelId: 'sk-markiza-plus1',
    sourceId: 'MarkizaPlus1.sk',
    name: 'Markíza +1',
    category: 'sk-live-hlavne',
    type: 'movie',
    year: 'ÉLŐ • Szlovák adó',
    releaseInfo: 'ÉLŐ • Szlovák adó',
    description: 'A Markíza egy órával késleltetett adása.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/MarkizaPlus1.sk%3ASD%3Ahd9850659d347fdfdee104823f2c068e6.m3u8',
        host: 'm3m8.gradetv.net',
        features: 'SD',
        playerUrl: 'https://gradetv.net/?q=Markíza +1',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/MarkizaPlus1.sk%3ASD%3Ahd9850659d347fdfdee104823f2c068e6.m3u8'
      },
      {
        sub_idx: 2,
        url: 'http://88.212.7.14/live/test_mpjedna_hevc/playlist.m3u8',
        host: '88.212.7.14',
        features: 'SD',
        playerUrl: 'https://gradetv.net/?q=Markíza +1',
        onlineUrl: 'http://88.212.7.14/live/test_mpjedna_hevc/playlist.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-markiza-plus1',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-ta3',
    channelId: 'sk-ta3',
    epgId: 'TA3.HD.sk',
    sourceId: 'TA3.sk',
    name: 'TA3',
    category: 'sk-live-hlavne',
    type: 'movie',
    year: 'ÉLŐ • Szlovák adó',
    releaseInfo: 'ÉLŐ • Szlovák adó',
    description: 'Szlovák hírcsatorna: folyamatos hírek, elemzések és közéleti műsorok.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/TA3.sk%3Afree-tv%3A446.m3u8',
        host: 'm3m8.gradetv.net',
        features: 'SD',
        playerUrl: 'https://gradetv.net/?q=TA3',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/TA3.sk%3Afree-tv%3A446.m3u8'
      },
      {
        sub_idx: 2,
        url: 'https://sktv.mxnticek.eu/new/stream.php?ch=TA3',
        host: 'sktv.mxnticek.eu',
        features: 'SD',
        playerUrl: 'https://gradetv.net/?q=TA3',
        onlineUrl: 'https://sktv.mxnticek.eu/new/stream.php?ch=TA3'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-ta3',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-tv-lux',
    channelId: 'sk-tv-lux',
    epgId: 'Lux.TV.HD.sk',
    sourceId: 'TVLux.sk',
    name: 'TV Lux',
    category: 'sk-live-hlavne',
    type: 'movie',
    year: 'ÉLŐ • 720p',
    releaseInfo: 'ÉLŐ • 720p',
    description: 'Katolikus családi és vallási csatorna.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/TVLux.sk%3ASD%3A15679.m3u8',
        host: 'm3m8.gradetv.net',
        features: '720p',
        playerUrl: 'https://gradetv.net/?q=TV Lux',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/TVLux.sk%3ASD%3A15679.m3u8'
      },
      {
        sub_idx: 2,
        url: 'https://stream.tvlux.sk/luxtv/luxtv-livestream/chunklist_w617812057.m3u8',
        host: 'stream.tvlux.sk',
        features: '720p',
        playerUrl: 'https://gradetv.net/?q=TV Lux',
        onlineUrl: 'https://stream.tvlux.sk/luxtv/luxtv-livestream/chunklist_w617812057.m3u8'
      },
      {
        sub_idx: 3,
        url: 'https://m3m8.gradetv.net/api/s/TVLux.sk%3ASD%3A15680.m3u8',
        host: 'm3m8.gradetv.net',
        features: '720p',
        playerUrl: 'https://gradetv.net/?q=TV Lux',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/TVLux.sk%3ASD%3A15680.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-tv-lux',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-tv8',
    channelId: 'sk-tv8',
    sourceId: 'TV8.sk',
    name: 'TV8',
    category: 'sk-live-hlavne',
    type: 'movie',
    year: 'ÉLŐ • 576p',
    releaseInfo: 'ÉLŐ • 576p',
    description: 'Regionális szlovák kereskedelmi csatorna (Nyitra környéke).',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/TV8.sk%3ASD%3A15330.m3u8',
        host: 'm3m8.gradetv.net',
        features: '576p',
        playerUrl: 'https://gradetv.net/?q=TV8',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/TV8.sk%3ASD%3A15330.m3u8'
      },
      {
        sub_idx: 2,
        url: 'https://m3m8.gradetv.net/api/s/TV8.sk%3ASD%3A15332.m3u8',
        host: 'm3m8.gradetv.net',
        features: '576p',
        playerUrl: 'https://gradetv.net/?q=TV8',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/TV8.sk%3ASD%3A15332.m3u8'
      },
      {
        sub_idx: 3,
        url: 'https://dash3.antik.sk/live/test_osem/playlist.m3u8',
        host: 'dash3.antik.sk',
        features: '576p',
        playerUrl: 'https://gradetv.net/?q=TV8',
        onlineUrl: 'https://dash3.antik.sk/live/test_osem/playlist.m3u8'
      },
      {
        sub_idx: 4,
        url: 'https://m3m8.gradetv.net/api/s/TV8.sk%3ASD%3A15331.m3u8',
        host: 'm3m8.gradetv.net',
        features: '360p',
        playerUrl: 'https://gradetv.net/?q=TV8',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/TV8.sk%3ASD%3A15331.m3u8'
      },
      {
        sub_idx: 5,
        url: 'http://109.74.145.11:1935/tv8/mp4:tv8.stream_360p/playlist.m3u8',
        host: '109.74.145.11:1935',
        features: '360p',
        playerUrl: 'https://gradetv.net/?q=TV8',
        onlineUrl: 'http://109.74.145.11:1935/tv8/mp4:tv8.stream_360p/playlist.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-tv8',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-tv9',
    channelId: 'sk-tv9',
    sourceId: 'TV9.sk',
    name: 'TV9',
    category: 'sk-live-hlavne',
    type: 'movie',
    year: 'ÉLŐ • Szlovák adó',
    releaseInfo: 'ÉLŐ • Szlovák adó',
    description: 'Regionális szlovák csatorna (Kassa / Košice).',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/TV9.sk%3ASD%3A15339.m3u8',
        host: 'm3m8.gradetv.net',
        features: 'SD',
        playerUrl: 'https://gradetv.net/?q=TV9',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/TV9.sk%3ASD%3A15339.m3u8'
      },
      {
        sub_idx: 2,
        url: 'https://dash4.antik.sk/live/test_tv9/playlist.m3u8',
        host: 'dash4.antik.sk',
        features: 'SD',
        playerUrl: 'https://gradetv.net/?q=TV9',
        onlineUrl: 'https://dash4.antik.sk/live/test_tv9/playlist.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-tv9',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-senzi',
    channelId: 'sk-senzi',
    epgId: 'Senzi.sk',
    sourceId: 'Senzi.sk',
    name: 'Senzi',
    category: 'sk-live-hlavne',
    type: 'movie',
    year: 'ÉLŐ • 720p',
    releaseInfo: 'ÉLŐ • 720p',
    description: 'Szlovák zenei és szórakoztató csatorna.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/Senzi.sk%3ASD%3A13236.m3u8',
        host: 'm3m8.gradetv.net',
        features: '720p',
        playerUrl: 'https://gradetv.net/?q=Senzi',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/Senzi.sk%3ASD%3A13236.m3u8'
      },
      {
        sub_idx: 2,
        url: 'http://lb.streaming.sk/senzi/stream/playlist.m3u8',
        host: 'lb.streaming.sk',
        features: '720p',
        playerUrl: 'https://gradetv.net/?q=Senzi',
        onlineUrl: 'http://lb.streaming.sk/senzi/stream/playlist.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-senzi',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-haha',
    channelId: 'sk-haha',
    sourceId: 'HAHATV.sk',
    name: 'HAHA TV',
    category: 'sk-live-hlavne',
    type: 'movie',
    year: 'ÉLŐ • Szlovák adó',
    releaseInfo: 'ÉLŐ • Szlovák adó',
    description: 'Vígjáték- és szórakoztató csatorna.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/HAHATV.sk%3ASD%3A7151.m3u8',
        host: 'm3m8.gradetv.net',
        features: 'SD',
        playerUrl: 'https://gradetv.net/?q=HAHA TV',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/HAHATV.sk%3ASD%3A7151.m3u8'
      },
      {
        sub_idx: 2,
        url: 'https://dash3.antik.sk/live/test_haha_tv/playlist.m3u8',
        host: 'dash3.antik.sk',
        features: 'SD',
        playerUrl: 'https://gradetv.net/?q=HAHA TV',
        onlineUrl: 'https://dash3.antik.sk/live/test_haha_tv/playlist.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-haha',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-arena-sport-1',
    channelId: 'sk-arena-sport-1',
    epgId: 'Arena.Sport.1.HD.sk',
    sourceId: 'ArenaSport1.sk',
    name: 'Arena Sport 1',
    category: 'sk-live-sport',
    type: 'movie',
    year: 'ÉLŐ • Szlovák adó',
    releaseInfo: 'ÉLŐ • Szlovák adó',
    description: 'Szlovák sportcsatorna: élő labdarúgás, jégkorong és tenisz.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/ArenaSport1.sk%3ASD%3Ahe9999dab9c7ec91b71cfc533d7acb8dc.m3u8',
        host: 'm3m8.gradetv.net',
        features: 'SD',
        playerUrl: 'https://gradetv.net/?q=Arena Sport 1',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/ArenaSport1.sk%3ASD%3Ahe9999dab9c7ec91b71cfc533d7acb8dc.m3u8'
      },
      {
        sub_idx: 2,
        url: 'http://88.212.15.50/live/test_arenasport/playlist.m3u8',
        host: '88.212.15.50',
        features: 'SD',
        playerUrl: 'https://gradetv.net/?q=Arena Sport 1',
        onlineUrl: 'http://88.212.15.50/live/test_arenasport/playlist.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-arena-sport-1',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-arena-sport-2',
    channelId: 'sk-arena-sport-2',
    epgId: 'Arena.Sport.2.HD.sk',
    sourceId: 'ArenaSport2.sk',
    name: 'Arena Sport 2',
    category: 'sk-live-sport',
    type: 'movie',
    year: 'ÉLŐ • Szlovák adó',
    releaseInfo: 'ÉLŐ • Szlovák adó',
    description: 'Az Arena Sport második szlovák sportadója.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/ArenaSport2.sk%3ASD%3Ahb1605f5f6baf5599a349ab0fde68fb6f.m3u8',
        host: 'm3m8.gradetv.net',
        features: 'SD',
        playerUrl: 'https://gradetv.net/?q=Arena Sport 2',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/ArenaSport2.sk%3ASD%3Ahb1605f5f6baf5599a349ab0fde68fb6f.m3u8'
      },
      {
        sub_idx: 2,
        url: 'http://88.212.15.50/live/test_arenasport_dva/playlist.m3u8',
        host: '88.212.15.50',
        features: 'SD',
        playerUrl: 'https://gradetv.net/?q=Arena Sport 2',
        onlineUrl: 'http://88.212.15.50/live/test_arenasport_dva/playlist.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-arena-sport-2',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-stvr-sport',
    channelId: 'sk-stvr-sport',
    epgId: ':ŠPORT.HD.sk',
    sourceId: 'Sport.sk',
    name: 'STVR Šport',
    category: 'sk-live-sport',
    type: 'movie',
    year: 'ÉLŐ • 1080p',
    releaseInfo: 'ÉLŐ • 1080p',
    description: 'A szlovák közszolgálati sportcsatorna élő közvetítésekkel.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/Sport.sk%3ASD%3Ah6093db6655a1d328e20ef122d01a87d2.m3u8',
        host: 'm3m8.gradetv.net',
        features: '1080p',
        playerUrl: 'https://gradetv.net/?q=STVR Šport',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/Sport.sk%3ASD%3Ah6093db6655a1d328e20ef122d01a87d2.m3u8'
      },
      {
        sub_idx: 2,
        url: 'http://88.212.15.50/live/test_rtvs_sport_hevc/playlist.m3u8',
        host: '88.212.15.50',
        features: '1080p',
        playerUrl: 'https://gradetv.net/?q=STVR Šport',
        onlineUrl: 'http://88.212.15.50/live/test_rtvs_sport_hevc/playlist.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-stvr-sport',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-prima',
    channelId: 'sk-prima',
    epgId: 'Prima.SK.HD.sk',
    sourceId: 'PrimaSK.sk',
    name: 'Prima SK',
    category: 'sk-live-film',
    type: 'movie',
    year: 'ÉLŐ • Szlovák adó',
    releaseInfo: 'ÉLŐ • Szlovák adó',
    description: 'Szlovák általános szórakoztató csatorna.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/PrimaSK.sk%3AHD%3Ah0f61eb2ed898968291557b0aeb571a64.m3u8',
        host: 'm3m8.gradetv.net',
        features: 'SD',
        playerUrl: 'https://gradetv.net/?q=Prima SK',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/PrimaSK.sk%3AHD%3Ah0f61eb2ed898968291557b0aeb571a64.m3u8'
      },
      {
        sub_idx: 2,
        url: 'http://88.212.15.50/live/test_prima_plus_25p/playlist.m3u8',
        host: '88.212.15.50',
        features: 'SD',
        playerUrl: 'https://gradetv.net/?q=Prima SK',
        onlineUrl: 'http://88.212.15.50/live/test_prima_plus_25p/playlist.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-prima',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-prima-cool',
    channelId: 'sk-prima-cool',
    epgId: 'Prima.COOL.SK.HD.sk',
    sourceId: 'PrimaCoolSK.sk',
    name: 'Prima Cool SK',
    category: 'sk-live-film',
    type: 'movie',
    year: 'ÉLŐ • 1080p',
    releaseInfo: 'ÉLŐ • 1080p',
    description: 'Fiatalos szórakoztató és sorozatcsatorna.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/PrimaCoolSK.sk%3ASD%3Ahbdb7c53836abecebf4939e8e40000cfa.m3u8',
        host: 'm3m8.gradetv.net',
        features: '1080p',
        playerUrl: 'https://gradetv.net/?q=Prima Cool SK',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/PrimaCoolSK.sk%3ASD%3Ahbdb7c53836abecebf4939e8e40000cfa.m3u8'
      },
      {
        sub_idx: 2,
        url: 'http://88.212.15.50/live/prima_cool_avc_25p/playlist.m3u8',
        host: '88.212.15.50',
        features: '1080p',
        playerUrl: 'https://gradetv.net/?q=Prima Cool SK',
        onlineUrl: 'http://88.212.15.50/live/prima_cool_avc_25p/playlist.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-prima-cool',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-prima-krimi',
    channelId: 'sk-prima-krimi',
    epgId: 'Prima.Krimi.HD.sk',
    sourceId: 'PrimaKrimiSK.sk',
    name: 'Prima Krimi SK',
    category: 'sk-live-film',
    type: 'movie',
    year: 'ÉLŐ • Szlovák adó',
    releaseInfo: 'ÉLŐ • Szlovák adó',
    description: 'Krimi- és nyomozósorozatok.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/PrimaKrimiSK.sk%3AHD%3Ah955bcc98a6d7207cb4d27ff11602ae5a.m3u8',
        host: 'm3m8.gradetv.net',
        features: 'SD',
        playerUrl: 'https://gradetv.net/?q=Prima Krimi SK',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/PrimaKrimiSK.sk%3AHD%3Ah955bcc98a6d7207cb4d27ff11602ae5a.m3u8'
      },
      {
        sub_idx: 2,
        url: 'http://88.212.15.50/live/prima_krimi_avc_25p/playlist.m3u8',
        host: '88.212.15.50',
        features: 'SD',
        playerUrl: 'https://gradetv.net/?q=Prima Krimi SK',
        onlineUrl: 'http://88.212.15.50/live/prima_krimi_avc_25p/playlist.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-prima-krimi',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-prima-love',
    channelId: 'sk-prima-love',
    epgId: 'Prima.LOVE.SK.HD.sk',
    sourceId: 'PrimaloveSK.sk',
    name: 'Prima Love SK',
    category: 'sk-live-film',
    type: 'movie',
    year: 'ÉLŐ • 1080p',
    releaseInfo: 'ÉLŐ • 1080p',
    description: 'Romantikus filmek és sorozatok.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/PrimaloveSK.sk%3ASD%3Ah62c34bcdb06c3b8ef9b8fbd64bb6860b.m3u8',
        host: 'm3m8.gradetv.net',
        features: '1080p',
        playerUrl: 'https://gradetv.net/?q=Prima Love SK',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/PrimaloveSK.sk%3ASD%3Ah62c34bcdb06c3b8ef9b8fbd64bb6860b.m3u8'
      },
      {
        sub_idx: 2,
        url: 'http://88.212.15.50/live/prima_love_avc_25p/playlist.m3u8',
        host: '88.212.15.50',
        features: '1080p',
        playerUrl: 'https://gradetv.net/?q=Prima Love SK',
        onlineUrl: 'http://88.212.15.50/live/prima_love_avc_25p/playlist.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-prima-love',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-ducktv',
    channelId: 'sk-ducktv',
    epgId: 'Duck.TV.HD.sk',
    sourceId: 'ducktv.sk',
    name: 'ducktv',
    category: 'sk-live-film',
    type: 'movie',
    year: 'ÉLŐ • 720p',
    releaseInfo: 'ÉLŐ • 720p',
    description: 'Rajzfilmcsatorna a legkisebbeknek.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/ducktv.sk%3AHD%3A5858.m3u8',
        host: 'm3m8.gradetv.net',
        features: '720p',
        playerUrl: 'https://gradetv.net/?q=ducktv',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/ducktv.sk%3AHD%3A5858.m3u8'
      },
      {
        sub_idx: 2,
        url: 'https://dash3.antik.sk/live/duck_tv/index.m3u8',
        host: 'dash3.antik.sk',
        features: '720p',
        playerUrl: 'https://gradetv.net/?q=ducktv',
        onlineUrl: 'https://dash3.antik.sk/live/duck_tv/index.m3u8'
      },
      {
        sub_idx: 3,
        url: 'https://m3m8.gradetv.net/api/s/ducktv.sk%3ASD%3A5859.m3u8',
        host: 'm3m8.gradetv.net',
        features: '720p',
        playerUrl: 'https://gradetv.net/?q=ducktv',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/ducktv.sk%3ASD%3A5859.m3u8'
      },
      {
        sub_idx: 4,
        url: 'https://jmp2.uk/stvp-ESBC4700001GR',
        host: 'jmp2.uk',
        features: '720p',
        playerUrl: 'https://gradetv.net/?q=ducktv',
        onlineUrl: 'https://jmp2.uk/stvp-ESBC4700001GR'
      },
      {
        sub_idx: 5,
        url: 'https://m3m8.gradetv.net/api/s/ducktv.sk%3ASD%3A5860.m3u8',
        host: 'm3m8.gradetv.net',
        features: '720p',
        playerUrl: 'https://gradetv.net/?q=ducktv',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/ducktv.sk%3ASD%3A5860.m3u8'
      },
      {
        sub_idx: 6,
        url: 'https://mmm-dk.otteravision.com/DexaYJdJXkLqFxTK_DuckTVHDSAMS/DuckTVHDSAMS.stream/playlist.m3u8',
        host: 'mmm-dk.otteravision.com',
        features: '720p',
        playerUrl: 'https://gradetv.net/?q=ducktv',
        onlineUrl: 'https://mmm-dk.otteravision.com/DexaYJdJXkLqFxTK_DuckTVHDSAMS/DuckTVHDSAMS.stream/playlist.m3u8'
      },
      {
        sub_idx: 7,
        url: 'https://m3m8.gradetv.net/api/s/ducktv.sk%3ASD%3A5861.m3u8',
        host: 'm3m8.gradetv.net',
        features: '720p',
        playerUrl: 'https://gradetv.net/?q=ducktv',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/ducktv.sk%3ASD%3A5861.m3u8'
      },
      {
        sub_idx: 8,
        url: 'https://m3m8.gradetv.net/api/s/ducktv.sk%3ASD%3A5862.m3u8',
        host: 'm3m8.gradetv.net',
        features: '720p',
        playerUrl: 'https://gradetv.net/?q=ducktv',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/ducktv.sk%3ASD%3A5862.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-ducktv',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-ducktv-plus',
    channelId: 'sk-ducktv-plus',
    sourceId: 'ducktvPLUS.sk',
    name: 'ducktv PLUS',
    category: 'sk-live-film',
    type: 'movie',
    year: 'ÉLŐ • Szlovák adó',
    releaseInfo: 'ÉLŐ • Szlovák adó',
    description: 'A ducktv kiegészítő gyerekcsatornája.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/ducktvPLUS.sk%3ASD%3A5863.m3u8',
        host: 'm3m8.gradetv.net',
        features: 'SD',
        playerUrl: 'https://gradetv.net/?q=ducktv PLUS',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/ducktvPLUS.sk%3ASD%3A5863.m3u8'
      },
      {
        sub_idx: 2,
        url: 'https://dash3.antik.sk/live/test_duck_plus/playlist.m3u8',
        host: 'dash3.antik.sk',
        features: 'SD',
        playerUrl: 'https://gradetv.net/?q=ducktv PLUS',
        onlineUrl: 'https://dash3.antik.sk/live/test_duck_plus/playlist.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-ducktv-plus',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-lifetv',
    channelId: 'sk-lifetv',
    sourceId: 'LifeTv.sk',
    name: 'LifeTv',
    category: 'sk-live-film',
    type: 'movie',
    year: 'ÉLŐ • 1080p',
    releaseInfo: 'ÉLŐ • 1080p',
    description: 'Életmód, gasztronómia és szabadidő.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/LifeTv.sk%3ASD%3A8631.m3u8',
        host: 'm3m8.gradetv.net',
        features: '1080p',
        playerUrl: 'https://gradetv.net/?q=LifeTv',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/LifeTv.sk%3ASD%3A8631.m3u8'
      },
      {
        sub_idx: 2,
        url: 'https://lifetv.mpks.sk/s.m3u8',
        host: 'lifetv.mpks.sk',
        features: '1080p',
        playerUrl: 'https://gradetv.net/?q=LifeTv',
        onlineUrl: 'https://lifetv.mpks.sk/s.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-lifetv',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-turbo-tv',
    channelId: 'sk-turbo-tv',
    sourceId: 'TurboTV.sk',
    name: 'Turbo TV',
    category: 'sk-live-film',
    type: 'movie',
    year: 'ÉLŐ • 1080p',
    releaseInfo: 'ÉLŐ • 1080p',
    description: 'Zenei és szórakoztató csatorna.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/TurboTV.sk%3ASD%3A15221.m3u8',
        host: 'm3m8.gradetv.net',
        features: '1080p',
        playerUrl: 'https://gradetv.net/?q=Turbo TV',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/TurboTV.sk%3ASD%3A15221.m3u8'
      },
      {
        sub_idx: 2,
        url: 'https://dash3.antik.sk/live/turbo_tv_avc_25p/playlist.m3u8',
        host: 'dash3.antik.sk',
        features: '1080p',
        playerUrl: 'https://gradetv.net/?q=Turbo TV',
        onlineUrl: 'https://dash3.antik.sk/live/turbo_tv_avc_25p/playlist.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-turbo-tv',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-tv-central',
    channelId: 'sk-tv-central',
    sourceId: 'TVCentral.sk',
    name: 'TV Central',
    category: 'sk-live-helyi',
    type: 'movie',
    year: 'ÉLŐ • 540p',
    releaseInfo: 'ÉLŐ • 540p',
    description: 'Közép-szlovákiai regionális televízió.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/TVCentral.sk%3ASD%3A15495.m3u8',
        host: 'm3m8.gradetv.net',
        features: '540p',
        playerUrl: 'https://gradetv.net/?q=TV Central',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/TVCentral.sk%3ASD%3A15495.m3u8'
      },
      {
        sub_idx: 2,
        url: 'https://arenasportslovakia.ddns.net/hls/cetv2.m3u8',
        host: 'arenasportslovakia.ddns.net',
        features: '540p',
        playerUrl: 'https://gradetv.net/?q=TV Central',
        onlineUrl: 'https://arenasportslovakia.ddns.net/hls/cetv2.m3u8'
      },
      {
        sub_idx: 3,
        url: 'https://m3m8.gradetv.net/api/s/TVCentral.sk%3ASD%3A15496.m3u8',
        host: 'm3m8.gradetv.net',
        features: '540p',
        playerUrl: 'https://gradetv.net/?q=TV Central',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/TVCentral.sk%3ASD%3A15496.m3u8'
      },
      {
        sub_idx: 4,
        url: 'https://dash4.antik.sk/live/test_central/playlist.m3u8',
        host: 'dash4.antik.sk',
        features: '540p',
        playerUrl: 'https://gradetv.net/?q=TV Central',
        onlineUrl: 'https://dash4.antik.sk/live/test_central/playlist.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-tv-central',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-tv-panorama',
    channelId: 'sk-tv-panorama',
    sourceId: 'TVPanorama.sk',
    name: 'TV Panorama',
    category: 'sk-live-helyi',
    type: 'movie',
    year: 'ÉLŐ • 1080p',
    releaseInfo: 'ÉLŐ • 1080p',
    description: 'Regionális szlovák televízió.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/TVPanorama.sk%3ASD%3A15802.m3u8',
        host: 'm3m8.gradetv.net',
        features: '1080p',
        playerUrl: 'https://gradetv.net/?q=TV Panorama',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/TVPanorama.sk%3ASD%3A15802.m3u8'
      },
      {
        sub_idx: 2,
        url: 'https://public.live.rebit.tv/live/20750f0b-e12d-4915-a4c3-47c5db9ccbf6/main.m3u8',
        host: 'public.live.rebit.tv',
        features: '1080p',
        playerUrl: 'https://gradetv.net/?q=TV Panorama',
        onlineUrl: 'https://public.live.rebit.tv/live/20750f0b-e12d-4915-a4c3-47c5db9ccbf6/main.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-tv-panorama',
      isLive: true
    }
  },
  {
    id: 'onlinestream-live-sk-mtr',
    channelId: 'sk-mtr',
    sourceId: 'MTR.sk',
    name: 'MTR',
    category: 'sk-live-helyi',
    type: 'movie',
    year: 'ÉLŐ • 1080p',
    releaseInfo: 'ÉLŐ • 1080p',
    description: 'Rózsahegyi (Ružomberok) regionális televízió.',
    mtvaKey: null,
    streams: [
      {
        sub_idx: 1,
        url: 'https://m3m8.gradetv.net/api/s/MTR.sk%3ASD%3A9484.m3u8',
        host: 'm3m8.gradetv.net',
        features: '1080p',
        playerUrl: 'https://gradetv.net/?q=MTR',
        onlineUrl: 'https://m3m8.gradetv.net/api/s/MTR.sk%3ASD%3A9484.m3u8'
      },
      {
        sub_idx: 2,
        url: 'https://cdnsk003.panaccess.com/local/Ruzomberok/index.m3u8',
        host: 'cdnsk003.panaccess.com',
        features: '1080p',
        playerUrl: 'https://gradetv.net/?q=MTR',
        onlineUrl: 'https://cdnsk003.panaccess.com/local/Ruzomberok/index.m3u8'
      }
    ],
    behaviorHints: {
      defaultVideoId: 'onlinestream-live-sk-mtr',
      isLive: true
    }
  }
];

module.exports = {
  SK_CATEGORIES,
  SK_CHANNELS
};
