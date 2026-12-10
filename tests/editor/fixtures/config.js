/* Synthetic invitation template used by the editor tests (shape of _invitation_json_config). */
window.ALTEGENA_FIXTURE = {
	canvas: { width: 1345, height: 955, bg_image: 'fixtures/paper.svg' },
	layers: [
		{ id: 'tarih', type: 'text', label: 'Tarih', default_text: '25 Ekim 2024 Pazar', hidden_on_frontend: false,
			style: { left: '10%', top: '8%', width: '80%', rotate: '0', fontFamily: 'Vollkorn SC', fontSize: '34px', color: '#3B2F22', textAlign: 'center' } },
		{ id: 'saat', type: 'text', label: 'Saat', default_text: 'Saat 19.00', hidden_on_frontend: false,
			style: { left: '10%', top: '15%', width: '80%', rotate: '0', fontFamily: 'Vollkorn SC', fontSize: '28px', color: '#3B2F22', textAlign: 'center' } },
		{ id: 'salon_adi', type: 'text', label: 'Salon adı', default_text: 'Kadıköy Evlendirme Dairesi', hidden_on_frontend: false,
			style: { left: '10%', top: '21%', width: '80%', rotate: '0', fontFamily: 'Darleston', fontSize: '64px', color: '#8A6A2F', textAlign: 'center' } },
		{ id: 'salon', type: 'text', label: 'Salon', default_text: 'Kadıköy / İstanbul', hidden_on_frontend: false,
			style: { left: '10%', top: '33%', width: '80%', rotate: '0', fontFamily: 'Vollkorn SC', fontSize: '26px', color: '#3B2F22', textAlign: 'center' } },
		{ id: 'mesaj', type: 'text', label: 'Davetiye mesajı', default_text: 'Hayatımızın en güzel gününde\\nsizleri de aramızda\\ngörmekten mutluluk duyarız', hidden_on_frontend: false,
			style: { left: '10%', top: '41%', width: '80%', rotate: '0', fontFamily: 'Vollkorn SC', fontSize: '28px', color: '#3B2F22', textAlign: 'center' } },
		{ id: 'davetlisiniz', type: 'text', label: 'Davetlisiniz', default_text: 'Davetlisiniz', hidden_on_frontend: true,
			style: { left: '10%', top: '62%', width: '80%', rotate: '0', fontFamily: 'Darleston', fontSize: '48px', color: '#8A6A2F', textAlign: 'center' } },
		{ id: 'kiz_ailesi', type: 'text', label: 'Kız ailesi', default_text: 'Ayşe & Mehmet Yılmaz', hidden_on_frontend: false,
			style: { left: '6%', top: '76%', width: '40%', rotate: '-8', fontFamily: 'Vollkorn SC', fontSize: '26px', color: '#3B2F22', textAlign: 'center' } },
		{ id: 'erkek_ailesi', type: 'text', label: 'Erkek ailesi', default_text: 'Fatma & Ali Demir', hidden_on_frontend: false,
			style: { left: '54%', top: '76%', width: '40%', rotate: '0', fontFamily: 'Vollkorn SC', fontSize: '26px', color: '#3B2F22', textAlign: 'center' } }
	]
};
