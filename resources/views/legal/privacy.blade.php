@php($company = config('legal.company'))
@php($email = config('legal.email'))
<x-legal title="Privacy policy" title-ms="Dasar privasi">
    <x-slot:en>
        <p>This policy explains what {{ $company }} ("we") does with your personal data when you contact us on WhatsApp or by email. Our staff read and answer those messages in our own system, Sahut.</p>

        <h2>What we collect</h2>
        <ul>
            <li>Your phone number or email address, and the name shown on your WhatsApp or email account.</li>
            <li>The messages you send us and our replies, with their dates, reactions and delivery status.</li>
            <li>Pictures, voice notes, documents and other files you send.</li>
            <li>Details our staff add to help you, such as your department, role or location, notes, labels and support tickets.</li>
        </ul>
        <p>This comes from you, from WhatsApp or your email service when a message is delivered, and from our staff. You choose what to send, but we cannot reply without your number or address. Please do not send passwords or bank card details.</p>

        <h2>What we use it for</h2>
        <ul>
            <li>To answer you and follow up on your request.</li>
            <li>To keep a record of what was asked and what was done.</li>
            <li>To measure and improve how quickly and how well we reply.</li>
            <li>To keep our systems secure and to meet legal duties.</li>
        </ul>
        <p>We do not sell your personal data or use your messages for advertising.</p>

        <h2>Who can see it</h2>
        <ul>
            <li>Our staff who are signed in to Sahut.</li>
            <li>Meta, which runs WhatsApp, and the email providers that carry messages between us. They handle data under their own privacy policies.</li>
            <li>Our other internal systems, which may include an AI assistant that helps staff read, sort or answer messages, and the providers that run them for us.</li>
            <li>Authorities, when the law requires it.</li>
        </ul>
        <p>Some of these providers may process data outside Malaysia.</p>

        <h2>How long we keep it</h2>
        <p>We keep messages and their files for as long as we need them for the purposes above or as the law requires, or until you ask us to delete them and we have no legal reason to keep them.</p>

        <h2>How we protect it</h2>
        <p>Sahut can only be opened by staff with an account, and files you send are not public. No system is completely secure, but we work to prevent loss, misuse and unauthorised access.</p>

        <h2>Your choices</h2>
        <p>You can ask to see or correct your personal data, limit how we use it, withdraw your consent, or have it deleted. See <a href="{{ route('legal.data-deletion', request()->only('lang')) }}">how to delete your data</a>.</p>

        <h2>Contact us</h2>
        @if ($email)
            <p>Write to {{ $company }} at <a href="mailto:{{ $email }}">{{ $email }}</a>.</p>
        @else
            <p>Send a message to the WhatsApp number or email address where you contacted {{ $company }}.</p>
        @endif
        <p>If we change this policy, we will post the new version here with its date.</p>
    </x-slot>

    <x-slot:ms>
        <p>Dasar ini menerangkan apa yang {{ $company }} ("kami") lakukan dengan data peribadi anda apabila anda menghubungi kami melalui WhatsApp atau e-mel. Kakitangan kami membaca dan membalas mesej tersebut dalam sistem kami sendiri, Sahut.</p>

        <h2>Data yang kami kumpul</h2>
        <ul>
            <li>Nombor telefon atau alamat e-mel anda, dan nama yang dipaparkan pada akaun WhatsApp atau e-mel anda.</li>
            <li>Mesej yang anda hantar dan balasan kami, berserta tarikh, reaksi dan status penghantaran.</li>
            <li>Gambar, nota suara, dokumen dan fail lain yang anda hantar.</li>
            <li>Butiran yang ditambah oleh kakitangan untuk membantu anda, seperti jabatan, jawatan atau lokasi, nota, label dan tiket sokongan.</li>
        </ul>
        <p>Data ini datang daripada anda, daripada WhatsApp atau perkhidmatan e-mel anda semasa mesej dihantar, dan daripada kakitangan kami. Anda memilih apa yang hendak dihantar, tetapi kami tidak dapat membalas tanpa nombor atau alamat anda. Jangan hantar kata laluan atau butiran kad bank.</p>

        <h2>Tujuan kami menggunakannya</h2>
        <ul>
            <li>Untuk membalas anda dan menyusuli permintaan anda.</li>
            <li>Untuk menyimpan rekod tentang apa yang diminta dan apa yang telah dilakukan.</li>
            <li>Untuk mengukur dan memperbaiki kepantasan dan mutu balasan kami.</li>
            <li>Untuk menjaga keselamatan sistem kami dan memenuhi kewajipan undang-undang.</li>
        </ul>
        <p>Kami tidak menjual data peribadi anda atau menggunakan mesej anda untuk pengiklanan.</p>

        <h2>Siapa yang boleh melihatnya</h2>
        <ul>
            <li>Kakitangan kami yang log masuk ke Sahut.</li>
            <li>Meta, yang mengendalikan WhatsApp, dan penyedia e-mel yang membawa mesej antara kita. Mereka mengendalikan data mengikut dasar privasi masing-masing.</li>
            <li>Sistem dalaman kami yang lain, yang mungkin termasuk pembantu AI yang membantu kakitangan membaca, menyusun atau membalas mesej, serta penyedia yang mengendalikannya untuk kami.</li>
            <li>Pihak berkuasa, apabila dikehendaki oleh undang-undang.</li>
        </ul>
        <p>Sesetengah penyedia ini mungkin memproses data di luar Malaysia.</p>

        <h2>Tempoh simpanan</h2>
        <p>Kami menyimpan mesej dan failnya selagi diperlukan untuk tujuan di atas atau seperti yang dikehendaki oleh undang-undang, atau sehingga anda meminta kami memadamnya dan tiada sebab undang-undang untuk kami menyimpannya.</p>

        <h2>Cara kami melindunginya</h2>
        <p>Sahut hanya boleh dibuka oleh kakitangan yang mempunyai akaun, dan fail yang anda hantar tidak dibuka kepada umum. Tiada sistem yang selamat sepenuhnya, tetapi kami berusaha mencegah kehilangan, penyalahgunaan dan capaian tanpa kebenaran.</p>

        <h2>Pilihan anda</h2>
        <p>Anda boleh meminta untuk melihat atau membetulkan data peribadi anda, mengehadkan cara kami menggunakannya, menarik balik persetujuan, atau memadamnya. Lihat <a href="{{ route('legal.data-deletion', request()->only('lang')) }}">cara memadam data anda</a>.</p>

        <h2>Hubungi kami</h2>
        @if ($email)
            <p>Tulis kepada {{ $company }} di <a href="mailto:{{ $email }}">{{ $email }}</a>.</p>
        @else
            <p>Hantar mesej ke nombor WhatsApp atau alamat e-mel yang anda gunakan untuk menghubungi {{ $company }}.</p>
        @endif
        <p>Jika dasar ini berubah, kami akan memaparkan versi baharu di sini berserta tarikhnya.</p>
    </x-slot>
</x-legal>
