@php($company = config('legal.company'))
@php($email = config('legal.email'))
<x-legal title="Delete your data" title-ms="Padam data anda">
    <x-slot:en>
        <p>You can ask {{ $company }} to delete the personal data we hold from your WhatsApp or email messages.</p>

        <h2>How to ask</h2>
        <ol>
            @if ($email)
                <li>Email <a href="mailto:{{ $email }}?subject=Delete%20my%20data">{{ $email }}</a> with the subject "Delete my data", or send "Delete my data" to the WhatsApp number you contacted.</li>
            @else
                <li>Send "Delete my data" to the WhatsApp number or email address where you contacted us.</li>
            @endif
            <li>Tell us the phone number or email address you used to contact us.</li>
            <li>We may ask you to confirm from that number or address, so that nobody else can delete your data.</li>
            <li>We will tell you when it is done.</li>
        </ol>

        <h2>What we delete</h2>
        <p>Your messages and files, your contact details, and the notes and tickets about you in Sahut.</p>

        <h2>What may stay</h2>
        <p>We may keep records the law requires, and will tell you if so. Copies on your own phone or mailbox, and those held by WhatsApp or your email provider, are not ours to delete.</p>

        <p>More in our <a href="{{ route('legal.privacy', request()->only('lang')) }}">privacy policy</a>.</p>
    </x-slot>

    <x-slot:ms>
        <p>Anda boleh meminta {{ $company }} memadam data peribadi yang kami simpan daripada mesej WhatsApp atau e-mel anda.</p>

        <h2>Cara memohon</h2>
        <ol>
            @if ($email)
                <li>Hantar e-mel ke <a href="mailto:{{ $email }}?subject=Padam%20data%20saya">{{ $email }}</a> dengan tajuk "Padam data saya", atau hantar "Padam data saya" ke nombor WhatsApp yang anda hubungi.</li>
            @else
                <li>Hantar "Padam data saya" ke nombor WhatsApp atau alamat e-mel yang anda gunakan untuk menghubungi kami.</li>
            @endif
            <li>Beritahu kami nombor telefon atau alamat e-mel yang anda gunakan untuk menghubungi kami.</li>
            <li>Kami mungkin meminta anda mengesahkannya daripada nombor atau alamat itu, supaya orang lain tidak boleh memadam data anda.</li>
            <li>Kami akan memaklumkan anda apabila selesai.</li>
        </ol>

        <h2>Apa yang kami padam</h2>
        <p>Mesej dan fail anda, butiran hubungan anda, serta nota dan tiket tentang anda dalam Sahut.</p>

        <h2>Apa yang mungkin kekal</h2>
        <p>Kami mungkin menyimpan rekod yang dikehendaki oleh undang-undang, dan akan memaklumkan anda jika begitu. Salinan dalam telefon atau peti mel anda sendiri, dan yang disimpan oleh WhatsApp atau penyedia e-mel anda, bukan dalam kawalan kami.</p>

        <p>Maklumat lanjut dalam <a href="{{ route('legal.privacy', request()->only('lang')) }}">dasar privasi</a> kami.</p>
    </x-slot>
</x-legal>
