window.ZB_API = [
  'id-preview--c64056e3-5bb8-433c-a1be-6b6c8f8af450.lovable.app',
  'preview--c64056e3-5bb8-433c-a1be-6b6c8f8af450.lovable.app',
  'c64056e3-5bb8-433c-a1be-6b6c8f8af450.lovableproject.com',
  'oi-creation-club.lovable.app'
].includes(window.location.hostname) || window.ZB_LOVABLE_PREVIEW === true
  ? 'https://c--927092b6-7605-47b5-a76a-ac445c4aa0d2-prod.lovable.cloud/functions/v1/agenda'
  : ''
