@php($company = config('legal.company'))
<x-legal title="Terms of service" title-ms="Terma perkhidmatan">
    <x-slot:en>
        <p>These terms apply when you contact {{ $company }} ("we") on WhatsApp or by email.</p>

        <h2>What this service is</h2>
        <p>You can message us to ask questions or get help, and our staff reply. Some replies may be written with, or sent by, an AI assistant. Do not use this service for emergencies.</p>

        <h2>Using it fairly</h2>
        <p>Please do not send unlawful, abusive or misleading messages, spam or harmful files, or pretend to be someone else. We may stop replying to or block anyone who does.</p>

        <h2>Replies</h2>
        <p>We try to reply quickly and accurately, but cannot promise a reply time or that the service will always be available. If something matters to a decision you are making, ask us to confirm it.</p>

        <h2>WhatsApp and email</h2>
        <p>WhatsApp is run by Meta, and your email by your own provider. Their terms also apply, and your mobile operator may charge for data.</p>

        <h2>Your data</h2>
        <p>Our <a href="{{ route('legal.privacy', request()->only('lang')) }}">privacy policy</a> explains what we do with your personal data.</p>

        <h2>Law and changes</h2>
        <p>These terms follow the laws of Malaysia and do not take away rights the law gives you. If they change, we will post the new version here with its date.</p>
    </x-slot>

    <x-slot:ms>
        <p>Terma ini terpakai apabila anda menghubungi {{ $company }} ("kami") melalui WhatsApp atau e-mel.</p>

        <h2>Tentang perkhidmatan ini</h2>
        <p>Anda boleh menghantar mesej untuk bertanya atau mendapatkan bantuan, dan kakitangan kami akan membalas. Sesetengah balasan mungkin ditulis dengan bantuan, atau dihantar oleh, pembantu AI. Jangan gunakan perkhidmatan ini untuk kecemasan.</p>

        <h2>Penggunaan yang wajar</h2>
        <p>Jangan hantar mesej yang menyalahi undang-undang, kesat atau mengelirukan, spam atau fail berbahaya, atau menyamar sebagai orang lain. Kami boleh berhenti membalas atau menyekat sesiapa yang berbuat demikian.</p>

        <h2>Balasan</h2>
        <p>Kami berusaha membalas dengan cepat dan tepat, tetapi tidak dapat menjanjikan masa balasan atau perkhidmatan yang sentiasa tersedia. Jika sesuatu perkara penting untuk keputusan anda, minta kami mengesahkannya.</p>

        <h2>WhatsApp dan e-mel</h2>
        <p>WhatsApp dikendalikan oleh Meta, dan e-mel anda oleh penyedia anda sendiri. Terma mereka juga terpakai, dan syarikat telekomunikasi anda mungkin mengenakan caj data.</p>

        <h2>Data anda</h2>
        <p><a href="{{ route('legal.privacy', request()->only('lang')) }}">Dasar privasi</a> kami menerangkan apa yang kami lakukan dengan data peribadi anda.</p>

        <h2>Undang-undang dan perubahan</h2>
        <p>Terma ini tertakluk kepada undang-undang Malaysia dan tidak menghapuskan hak anda di sisi undang-undang. Jika terma berubah, kami akan memaparkan versi baharu di sini berserta tarikhnya.</p>
    </x-slot>
</x-legal>
