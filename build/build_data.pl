#!/usr/bin/perl
# Builds apps_script/Data.gs from the shared dummy data (read only).
# Run from anywhere:  perl portfolio-tools/07_performance_logbook/build/build_data.pl
use strict; use warnings; use utf8;
use FindBin;
binmode STDOUT, ':utf8';

my $ROOT  = "$FindBin::Bin/..";
my $CLEAN = "$ROOT/../data/clean";
my $OUT   = "$ROOT/apps_script/Data.gs";
my $FEED_FROM = '2026-01-01';

sub read_csv {
    my ($file) = @_;
    open my $fh, '<:encoding(UTF-8)', $file or die "Cannot open $file: $!";
    my @rows;
    while (my $line = <$fh>) {
        $line =~ s/\r?\n$//;
        my @f; my $cur = ''; my $q = 0;
        for my $ch (split //, $line) {
            if ($q) { if ($ch eq '"') { $q = 0 } else { $cur .= $ch } }
            elsif ($ch eq '"') { $q = 1 }
            elsif ($ch eq ',') { push @f, $cur; $cur = '' }
            else { $cur .= $ch }
        }
        push @f, $cur;
        push @rows, \@f;
    }
    my $head = shift @rows;
    return ($head, \@rows);
}
sub js { my $s = shift // ''; $s =~ s/\\/\\\\/g; $s =~ s/'/\\'/g; "'$s'" }

# --- sample log
my (undef, $ent) = read_csv("$CLEAN/logbook_entries.csv");
my (undef, $cps) = read_csv("$CLEAN/logbook_checkpoints.csv");
my %live; my %camp; my %ad;
for my $e (@$ent) { $live{ $e->[0] } = $e->[2]; $camp{ $e->[4] } = 1; $ad{ $e->[7] } = 1 if $e->[7] ne '' }

sub dnum { my ($y, $m, $d) = split /-/, shift; require Time::Local; int(Time::Local::timegm(0, 0, 0, $d, $m - 1, $y) / 86400) }
my %prev;
my @cprows;
for my $c (@$cps) {
    my ($id, $name, $due) = @$c;
    my $from = $prev{$id} // $live{$id};
    my $days = dnum($due) - dnum($from);
    $prev{$id} = $due;
    push @cprows, [ $id, $name, $days, @$c[3 .. 7], $due ];
}

# --- daily feed: spend + leads by campaign, impressions + 3-sec views by ad (only what the log needs)
my (undef, $codes) = read_csv("$CLEAN/dim_tracking_codes.csv");
my (%code2camp, %code2ad);
for (@$codes) { $code2camp{ $_->[0] } = $_->[6]; $code2ad{ $_->[0] } = $_->[9] }
my (%cday, %aday);
my (undef, $meta) = read_csv("$CLEAN/meta_daily.csv");
for (@$meta) {
    next if $_->[0] lt $FEED_FROM;
    my $c = $code2camp{ $_->[1] } or next;
    $cday{$c}{ $_->[0] }[0] += $_->[2] if $camp{$c};
    my $a = $code2ad{ $_->[1] } // '';
    if ($a ne '' && $ad{$a}) { $aday{$a}{ $_->[0] }[0] += $_->[3]; $aday{$a}{ $_->[0] }[1] += $_->[8] }
}
for my $f (['search_daily', 2, 3], ['youtube_daily', 1, 2]) {
    my (undef, $rows) = read_csv("$CLEAN/$f->[0].csv");
    for (@$rows) {
        next if $_->[0] lt $FEED_FROM;
        my $c = $code2camp{ $_->[ $f->[1] ] } or next;
        $cday{$c}{ $_->[0] }[0] += $_->[ $f->[2] ] if $camp{$c};
    }
}
my (undef, $leads) = read_csv("$CLEAN/leads.csv");
for (@$leads) {
    next if $_->[0] lt $FEED_FROM;
    my $c = $code2camp{ $_->[1] } or next;
    $cday{$c}{ $_->[0] }[1]++ if $camp{$c};
}
# compact series: one comma-joined string per campaign or ad, one value per day from the series start
my %all_days; $all_days{$_} = 1 for map { keys %$_ } values %cday;
my $feed_end = (sort keys %all_days)[-1];
sub series {
    my ($h, $idx, $fmt) = @_;
    my @d = sort keys %$h; my $s = $d[0]; my @v;
    for (my $n = dnum($s); $n <= dnum($d[-1]); $n++) {
        my @g = gmtime($n * 86400); my $k = sprintf('%04d-%02d-%02d', $g[5] + 1900, $g[4] + 1, $g[3]);
        my $x = $h->{$k}; push @v, $x ? sprintf($fmt, $x->[$idx] // 0) : '0';
    }
    return ($s, join(',', @v));
}
open my $out, '>:encoding(UTF-8)', $OUT or die $!;
print $out "// Performance Logbook · bundled sample data (made-up). Built by build/build_data.pl, do not edit by hand.\n";
print $out "// Sample log: 39 entries + their checkpoints. Daily feed: $FEED_FROM to $feed_end.\n\n";
print $out "var SAMPLE_DATA = {\n  demoToday: '2026-11-02',\n  feedEnd: '$feed_end',\n";
print $out "  entries: [\n" . join(",\n", map { '    [' . join(',', map { js($_) } @$_) . ']' } @$ent) . "\n  ],\n";
print $out "  // entry, checkpoint, days after previous, metric now, trend, reviewed on, reminder sent, change after, (due date: tests only)\n";
print $out "  checkpoints: [\n" . join(",\n", map { my @r = @$_; '    [' . join(',', js($r[0]), js($r[1]), $r[2], map { js($_) } @r[3 .. 8]) . ']' } @cprows) . "\n  ],\n";
print $out "  // daily series from 'start': campaign spend (Rs) + leads, ad impressions + 3-sec views\n  campaignFeed: {\n";
print $out join(",\n", map { my ($s, $sp) = series($cday{$_}, 0, '%.0f'); my (undef, $ld) = series($cday{$_}, 1, '%d'); "    $_: { start: '$s', spend: '$sp', leads: '$ld' }" } sort keys %cday) . "\n  },\n  adFeed: {\n";
print $out join(",\n", map { my ($s, $im) = series($aday{$_}, 0, '%d'); my (undef, $v3) = series($aday{$_}, 1, '%d'); "    '$_': { start: '$s', impressions: '$im', views3s: '$v3' }" } sort keys %aday) . "\n  }\n};\n";
close $out;
printf "Wrote %s: %d entries, %d checkpoints, %d campaign series, %d ad series (to %s)\n", $OUT, scalar @$ent, scalar @cprows, scalar(keys %cday), scalar(keys %aday), $feed_end;
