
const {
  Client, GatewayIntentBits, Partials, REST, Routes,
  SlashCommandBuilder, PermissionFlagsBits, ChannelType,
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  AttachmentBuilder, Events
} = require("discord.js");
const fs = require("node:fs");
const path = require("node:path");

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID; // Optional: faster command updates for one server

if (!TOKEN || !CLIENT_ID) {
  console.error("Missing DISCORD_TOKEN or CLIENT_ID environment variable.");
  process.exit(1);
}

const BRAND = 0x8B5CF6;
const TICKET_CATEGORY_NAME = "patrick-tickets";
const LOG_CHANNEL_NAME = "patrick-logs";
const DATA_DIR = path.join(__dirname, "data");
const WARNINGS_FILE = path.join(DATA_DIR, "warnings.json");

fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(WARNINGS_FILE)) fs.writeFileSync(WARNINGS_FILE, "{}");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildModeration
  ],
  partials: [Partials.Message, Partials.Channel, Partials.GuildMember]
});

const commands = [
  new SlashCommandBuilder().setName("help").setDescription("Show Patrick's command list"),
  new SlashCommandBuilder().setName("ping").setDescription("Check Patrick's latency"),
  new SlashCommandBuilder().setName("about").setDescription("About Patrick"),
  new SlashCommandBuilder().setName("serverinfo").setDescription("Show server information"),
  new SlashCommandBuilder().setName("userinfo").setDescription("Show information about a member")
    .addUserOption(o => o.setName("member").setDescription("Member to inspect")),
  new SlashCommandBuilder().setName("avatar").setDescription("Show a member's avatar")
    .addUserOption(o => o.setName("member").setDescription("Member whose avatar to show")),
  new SlashCommandBuilder().setName("setup").setDescription("Create Patrick's ticket category and logs channel")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName("ticket").setDescription("Post the button members use to open editing support tickets")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption(o => o.setName("channel").setDescription("Channel for the ticket panel").addChannelTypes(ChannelType.GuildText)),
  new SlashCommandBuilder().setName("close").setDescription("Close this ticket and save its transcript"),
  new SlashCommandBuilder().setName("claim").setDescription("Claim this ticket"),
  new SlashCommandBuilder().setName("add").setDescription("Add a member to this ticket")
    .addUserOption(o => o.setName("member").setDescription("Member to add").setRequired(true)),
  new SlashCommandBuilder().setName("remove").setDescription("Remove a member from this ticket")
    .addUserOption(o => o.setName("member").setDescription("Member to remove").setRequired(true)),
  new SlashCommandBuilder().setName("suggest").setDescription("Submit a server suggestion")
    .addStringOption(o => o.setName("idea").setDescription("Your suggestion").setRequired(true).setMaxLength(1000)),
  new SlashCommandBuilder().setName("poll").setDescription("Create a yes/no poll")
    .addStringOption(o => o.setName("question").setDescription("Poll question").setRequired(true).setMaxLength(250)),
  new SlashCommandBuilder().setName("announce").setDescription("Post an announcement")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption(o => o.setName("message").setDescription("Announcement text").setRequired(true).setMaxLength(1800)),
  new SlashCommandBuilder().setName("purge").setDescription("Delete recent messages")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(o => o.setName("amount").setDescription("Number of messages (1-100)").setRequired(true).setMinValue(1).setMaxValue(100)),
  new SlashCommandBuilder().setName("kick").setDescription("Kick a member")
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption(o => o.setName("member").setDescription("Member to kick").setRequired(true))
    .addStringOption(o => o.setName("reason").setDescription("Reason")),
  new SlashCommandBuilder().setName("ban").setDescription("Ban a member")
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption(o => o.setName("member").setDescription("Member to ban").setRequired(true))
    .addStringOption(o => o.setName("reason").setDescription("Reason")),
  new SlashCommandBuilder().setName("timeout").setDescription("Timeout a member")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName("member").setDescription("Member to timeout").setRequired(true))
    .addIntegerOption(o => o.setName("minutes").setDescription("Duration in minutes").setRequired(true).setMinValue(1).setMaxValue(40320))
    .addStringOption(o => o.setName("reason").setDescription("Reason")),
  new SlashCommandBuilder().setName("untimeout").setDescription("Remove a member's timeout")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName("member").setDescription("Member to untimeout").setRequired(true)),
  new SlashCommandBuilder().setName("warn").setDescription("Warn a member")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName("member").setDescription("Member to warn").setRequired(true))
    .addStringOption(o => o.setName("reason").setDescription("Reason").setRequired(true)),
  new SlashCommandBuilder().setName("warnings").setDescription("View a member's warnings")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName("member").setDescription("Member to inspect").setRequired(true)),
  new SlashCommandBuilder().setName("clearwarnings").setDescription("Clear a member's warnings")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName("member").setDescription("Member whose warnings to clear").setRequired(true)),
  new SlashCommandBuilder().setName("8ball").setDescription("Ask Patrick a question")
    .addStringOption(o => o.setName("question").setDescription("Your question").setRequired(true)),
  new SlashCommandBuilder().setName("coinflip").setDescription("Flip a coin"),
  new SlashCommandBuilder().setName("dice").setDescription("Roll a six-sided die"),
  new SlashCommandBuilder().setName("random").setDescription("Pick a random number")
    .addIntegerOption(o => o.setName("min").setDescription("Minimum number").setRequired(true))
    .addIntegerOption(o => o.setName("max").setDescription("Maximum number").setRequired(true)),
  new SlashCommandBuilder().setName("request").setDescription("Open a private free-editing request ticket")
];

const commandData = commands.map(c => c.toJSON());

async function registerCommands() {
  const rest = new REST({ version: "10" }).setToken(TOKEN);
  const route = GUILD_ID
    ? Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID)
    : Routes.applicationCommands(CLIENT_ID);
  await rest.put(route, { body: commandData });
  console.log(`Registered ${commandData.length} slash commands ${GUILD_ID ? "for guild " + GUILD_ID : "globally"}.`);
}

function makeEmbed(title, description) {
  return new EmbedBuilder().setColor(BRAND).setTitle(title).setDescription(description).setTimestamp();
}

async function findOrCreateTextChannel(guild, name, options = {}) {
  let channel = guild.channels.cache.find(c => c.type === ChannelType.GuildText && c.name === name);
  if (!channel) channel = await guild.channels.create({ name, ...options });
  return channel;
}

async function getLogs(guild) {
  return findOrCreateTextChannel(guild, LOG_CHANNEL_NAME, {
    topic: "Patrick audit logs. Keep this channel private to trusted staff.",
    permissionOverwrites: [
      { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] }
    ]
  });
}

async function log(guild, title, description, extra = {}) {
  try {
    const channel = await getLogs(guild);
    const embed = makeEmbed(title, description).addFields(
      { name: "When", value: `<t:${Math.floor(Date.now() / 1000)}:F>`, inline: false }
    );
    if (extra.fields) embed.addFields(extra.fields);
    if (extra.color) embed.setColor(extra.color);
    await channel.send({ embeds: [embed], files: extra.files || [] });
  } catch (err) {
    console.error("Could not write to logs:", err.message);
  }
}

function readWarnings() {
  try { return JSON.parse(fs.readFileSync(WARNINGS_FILE, "utf8")); }
  catch { return {}; }
}
function writeWarnings(data) {
  fs.writeFileSync(WARNINGS_FILE, JSON.stringify(data, null, 2));
}

function isTicket(channel) {
  return channel && channel.type === ChannelType.GuildText &&
    channel.name.startsWith("ticket-") && channel.topic?.includes("ticket-owner:");
}
function ticketOwnerId(channel) {
  const match = channel.topic?.match(/ticket-owner:(\d+)/);
  return match?.[1] || null;
}
function isStaff(member) {
  return member.permissions.has(PermissionFlagsBits.ManageChannels) ||
    member.permissions.has(PermissionFlagsBits.ManageGuild);
}
async function makeTranscript(channel) {
  const messages = [];
  let before;
  for (let page = 0; page < 10; page++) {
    const batch = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) });
    if (!batch.size) break;
    messages.push(...batch.values());
    before = batch.last().id;
    if (batch.size < 100) break;
  }
  messages.sort((a, b) => a.createdTimestamp - b.createdTimestamp);
  const lines = messages.map(m => {
    const stamp = new Date(m.createdTimestamp).toISOString();
    const content = (m.content || "").replace(/\n/g, " ");
    const files = [...m.attachments.values()].map(a => a.url).join(" ");
    return `[${stamp}] ${m.author?.tag || "Unknown"} (${m.author?.id || "?"}): ${content}${files ? " | Attachments: " + files : ""}`;
  });
  return new AttachmentBuilder(Buffer.from(lines.join("\n") || "No messages recorded.", "utf8"), {
    name: `${channel.name}-transcript.txt`
  });
}

async function closeTicket(channel, closedBy) {
  if (!isTicket(channel)) throw new Error("This command only works inside a Patrick ticket.");
  const guild = channel.guild;
  const owner = ticketOwnerId(channel) || "unknown";
  const transcript = await makeTranscript(channel);
  const logs = await getLogs(guild);
  await logs.send({
    embeds: [makeEmbed("Ticket closed", `**Channel:** #${channel.name}\n**Opened by:** <@${owner}>\n**Closed by:** ${closedBy}\nThe ticket channel will now be deleted.`)],
    files: [transcript]
  });
  await channel.send({ embeds: [makeEmbed("Ticket closed", "Transcript saved to the staff logs. This channel will now be deleted.")] }).catch(() => {});
  await log(guild, "Ticket deleted", `Ticket **#${channel.name}** was deleted after its transcript was saved.`);
  await channel.delete(`Ticket closed by ${closedBy}`);
}

async function createTicket(interaction) {
  const guild = interaction.guild;
  const existing = guild.channels.cache.find(c => isTicket(c) && ticketOwnerId(c) === interaction.user.id);
  if (existing) {
    return interaction.reply({ content: `You already have an open ticket: ${existing}`, ephemeral: true });
  }
  let category = guild.channels.cache.find(c => c.type === ChannelType.GuildCategory && c.name === TICKET_CATEGORY_NAME);
  if (!category) category = await guild.channels.create({ name: TICKET_CATEGORY_NAME, type: ChannelType.GuildCategory });
  const safeName = interaction.user.username.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12) || "member";
  const channel = await guild.channels.create({
    name: `ticket-${safeName}`,
    type: ChannelType.GuildText,
    parent: category.id,
    topic: `ticket-owner:${interaction.user.id}`,
    permissionOverwrites: [
      { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks] },
      { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks] }
    ]
  });
  await channel.send({
    content: `<@${interaction.user.id}>`,
    embeds: [makeEmbed("Editing request ticket", "Tell us what you need edited, include any deadline, reference links, and files. A staff member will respond when available.")],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("ticket_claim").setLabel("Claim").setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId("ticket_close").setLabel("Close ticket").setStyle(ButtonStyle.Danger)
    )]
  });
  await interaction.reply({ content: `Your ticket is ready: ${channel}`, ephemeral: true });
  await log(guild, "Ticket opened", `${channel} was opened by ${interaction.user.tag} (${interaction.user.id}).`);
}

client.once(Events.ClientReady, async readyClient => {
  console.log(`Patrick is online as ${readyClient.user.tag}`);
  try { await registerCommands(); }
  catch (err) { console.error("Slash command registration failed:", err); }
});

client.on(Events.InteractionCreate, async interaction => {
  try {
    if (interaction.isButton()) {
      if (interaction.customId === "ticket_open") return createTicket(interaction);
      if (interaction.customId === "ticket_claim") {
        if (!isTicket(interaction.channel)) return interaction.reply({ content: "This isn't a Patrick ticket.", ephemeral: true });
        if (!isStaff(interaction.member)) return interaction.reply({ content: "Only staff can claim tickets.", ephemeral: true });
        await interaction.channel.setTopic(`${interaction.channel.topic || ""} | claimed-by:${interaction.user.id}`);
        await interaction.reply({ embeds: [makeEmbed("Ticket claimed", `${interaction.user} has claimed this ticket.`)] });
        await log(interaction.guild, "Ticket claimed", `${interaction.user.tag} claimed #${interaction.channel.name}.`);
        return;
      }
      if (interaction.customId === "ticket_close") {
        if (!isTicket(interaction.channel)) return interaction.reply({ content: "This isn't a Patrick ticket.", ephemeral: true });
        const owner = ticketOwnerId(interaction.channel);
        if (interaction.user.id !== owner && !isStaff(interaction.member)) {
          return interaction.reply({ content: "Only the ticket owner or staff can close this ticket.", ephemeral: true });
        }
        await interaction.reply({ content: "Closing ticket and saving transcript...", ephemeral: true });
        await closeTicket(interaction.channel, `${interaction.user.tag} (${interaction.user.id})`);
        return;
      }
    }

    if (!interaction.isChatInputCommand()) return;
    const { commandName, guild, member, user, channel } = interaction;

    switch (commandName) {
      case "help": {
        const embed = makeEmbed("Patrick command guide",
          "**General:** `/ping` `/about` `/serverinfo` `/userinfo` `/avatar`\n" +
          "**Tickets:** `/setup` `/ticket` `/request` `/claim` `/close` `/add` `/remove`\n" +
          "**Moderation:** `/warn` `/warnings` `/clearwarnings` `/kick` `/ban` `/timeout` `/untimeout` `/purge`\n" +
          "**Utility:** `/suggest` `/poll` `/announce`\n" +
          "**Fun:** `/8ball` `/coinflip` `/dice` `/random`\n\n" +
          "Staff commands require the relevant Discord permissions.");
        return interaction.reply({ embeds: [embed], ephemeral: true });
      }
      case "ping":
        return interaction.reply({ embeds: [makeEmbed("Pong!", `Gateway: **${client.ws.ping}ms**`)], ephemeral: true });
      case "about":
        return interaction.reply({ embeds: [makeEmbed("About Patrick", "Patrick is the helper bot for Patrick's Editing Server, a community for free video-editing requests.")], ephemeral: true });
      case "serverinfo":
        return interaction.reply({ embeds: [makeEmbed(guild.name, `**Members:** ${guild.memberCount}\n**Created:** <t:${Math.floor(guild.createdTimestamp / 1000)}:D>\n**Owner:** <@${(await guild.fetchOwner()).id}>`)] });
      case "userinfo": {
        const target = interaction.options.getUser("member") || user;
        const targetMember = await guild.members.fetch(target.id).catch(() => null);
        return interaction.reply({ embeds: [makeEmbed(`User: ${target.tag}`, `**ID:** ${target.id}\n**Created:** <t:${Math.floor(target.createdTimestamp / 1000)}:F>\n**Joined:** ${targetMember ? `<t:${Math.floor(targetMember.joinedTimestamp / 1000)}:F>` : "Not in server"}`)] });
      }
      case "avatar": {
        const target = interaction.options.getUser("member") || user;
        return interaction.reply({ embeds: [makeEmbed(`${target.username}'s avatar`, target.displayAvatarURL({ size: 1024 }))] });
      }
      case "setup": {
        const category = guild.channels.cache.find(c => c.type === ChannelType.GuildCategory && c.name === TICKET_CATEGORY_NAME)
          || await guild.channels.create({ name: TICKET_CATEGORY_NAME, type: ChannelType.GuildCategory });
        const logs = await getLogs(guild);
        return interaction.reply({ embeds: [makeEmbed("Patrick setup complete", `Ticket category: **${category.name}**\nLogs channel: ${logs}\n\nMake sure staff roles have access to the ticket category and logs channel.`)], ephemeral: true });
      }
      case "ticket":
      case "request": {
        if (commandName === "ticket" && !member.permissions.has(PermissionFlagsBits.ManageGuild)) {
          return interaction.reply({ content: "You need Manage Server to post the ticket panel.", ephemeral: true });
        }
        if (commandName === "request") return createTicket(interaction);
        const target = interaction.options.getChannel("channel") || channel;
        return target.send({
          embeds: [makeEmbed("Need a free edit?", "Press the button below to open a private editing request ticket. Please include details, files, and any deadline.")],
          components: [new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId("ticket_open").setLabel("Open an editing ticket").setEmoji("🎬").setStyle(ButtonStyle.Primary)
          )]
        }).then(() => interaction.reply({ content: `Ticket panel posted in ${target}.`, ephemeral: true }));
      }
      case "close": {
        if (!isTicket(channel)) return interaction.reply({ content: "Use this inside a Patrick ticket.", ephemeral: true });
        if (user.id !== ticketOwnerId(channel) && !isStaff(member)) return interaction.reply({ content: "Only the ticket owner or staff can close this ticket.", ephemeral: true });
        await interaction.reply({ content: "Closing ticket and saving transcript...", ephemeral: true });
        return closeTicket(channel, `${user.tag} (${user.id})`);
      }
      case "claim": {
        if (!isTicket(channel)) return interaction.reply({ content: "Use this inside a Patrick ticket.", ephemeral: true });
        if (!isStaff(member)) return interaction.reply({ content: "Only staff can claim tickets.", ephemeral: true });
        await channel.setTopic(`${channel.topic || ""} | claimed-by:${user.id}`);
        await interaction.reply({ embeds: [makeEmbed("Ticket claimed", `${user} claimed this ticket.`)] });
        return log(guild, "Ticket claimed", `${user.tag} claimed #${channel.name}.`);
      }
      case "add":
      case "remove": {
        if (!isTicket(channel)) return interaction.reply({ content: "Use this inside a Patrick ticket.", ephemeral: true });
        if (!isStaff(member)) return interaction.reply({ content: "Only staff can manage ticket access.", ephemeral: true });
        const target = interaction.options.getUser("member");
        if (commandName === "add") {
          await channel.permissionOverwrites.edit(target.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true });
        } else {
          if (target.id === ticketOwnerId(channel)) return interaction.reply({ content: "You can't remove the ticket owner.", ephemeral: true });
          await channel.permissionOverwrites.delete(target.id).catch(() => {});
        }
        await interaction.reply({ content: `${target} ${commandName === "add" ? "added to" : "removed from"} this ticket.` });
        return log(guild, `Ticket member ${commandName}ed`, `${user.tag} ${commandName}ed ${target.tag} ${commandName === "add" ? "to" : "from"} #${channel.name}.`);
      }
      case "suggest": {
        const idea = interaction.options.getString("idea");
        const logs = await getLogs(guild);
        await logs.send({ embeds: [makeEmbed("New suggestion", `**From:** ${user}\n\n${idea}`)] });
        return interaction.reply({ content: "Your suggestion has been sent to the staff logs. Thanks!", ephemeral: true });
      }
      case "poll": {
        const question = interaction.options.getString("question");
        const msg = await interaction.reply({ content: `📊 **${question}**\nReact with 👍 or 👎`, fetchReply: true });
        await msg.react("👍"); await msg.react("👎");
        return;
      }
      case "announce": {
        const message = interaction.options.getString("message");
        await interaction.reply({ content: "Announcement posted.", ephemeral: true });
        return channel.send({ embeds: [makeEmbed("Announcement", message)] }).then(() => log(guild, "Announcement posted", `${user.tag} posted an announcement in #${channel.name}.`));
      }
      case "purge": {
        if (!channel.isTextBased() || !channel.bulkDelete) return interaction.reply({ content: "This channel doesn't support bulk deletion.", ephemeral: true });
        const amount = interaction.options.getInteger("amount");
        const deleted = await channel.bulkDelete(amount, true);
        await interaction.reply({ content: `Deleted ${deleted.size} recent messages. Messages older than 14 days cannot be bulk-deleted.`, ephemeral: true });
        return log(guild, "Messages purged", `${user.tag} deleted ${deleted.size} messages in #${channel.name}.`);
      }
      case "kick":
      case "ban":
      case "timeout":
      case "untimeout": {
        const target = interaction.options.getUser("member");
        const targetMember = await guild.members.fetch(target.id).catch(() => null);
        if (!targetMember) return interaction.reply({ content: "That member isn't in this server.", ephemeral: true });
        if (target.id === user.id) return interaction.reply({ content: "You can't moderate yourself.", ephemeral: true });
        const reason = interaction.options.getString("reason") || `Action by ${user.tag}`;
        if (commandName === "kick") await targetMember.kick(reason);
        if (commandName === "ban") await guild.members.ban(target.id, { reason });
        if (commandName === "timeout") await targetMember.timeout(interaction.options.getInteger("minutes") * 60000, reason);
        if (commandName === "untimeout") await targetMember.timeout(null, `Timeout removed by ${user.tag}`);
        await interaction.reply({ content: `${target.tag} has been ${commandName === "untimeout" ? "taken off timeout" : commandName + "ed"}.`, ephemeral: true });
        return log(guild, `Member ${commandName}`, `**Member:** ${target.tag} (${target.id})\n**Moderator:** ${user.tag}\n**Reason:** ${reason}`);
      }
      case "warn": {
        const target = interaction.options.getUser("member");
        const reason = interaction.options.getString("reason");
        const data = readWarnings();
        data[`${guild.id}:${target.id}`] ||= [];
        data[`${guild.id}:${target.id}`].push({ reason, moderator: user.tag, date: new Date().toISOString() });
        writeWarnings(data);
        await interaction.reply({ content: `${target.tag} has been warned.`, ephemeral: true });
        return log(guild, "Member warned", `**Member:** ${target.tag}\n**Moderator:** ${user.tag}\n**Reason:** ${reason}`);
      }
      case "warnings": {
        const target = interaction.options.getUser("member");
        const list = readWarnings()[`${guild.id}:${target.id}`] || [];
        const description = list.length ? list.map((w, i) => `**${i + 1}.** ${w.reason} · ${w.moderator} · ${w.date}`).join("\n") : "No warnings recorded.";
        return interaction.reply({ embeds: [makeEmbed(`Warnings for ${target.tag}`, description.slice(0, 4000))], ephemeral: true });
      }
      case "clearwarnings": {
        const target = interaction.options.getUser("member");
        const data = readWarnings();
        delete data[`${guild.id}:${target.id}`];
        writeWarnings(data);
        await interaction.reply({ content: `Warnings cleared for ${target.tag}.`, ephemeral: true });
        return log(guild, "Warnings cleared", `${user.tag} cleared warnings for ${target.tag}.`);
      }
      case "8ball": {
        const answers = ["Definitely.", "Probably.", "Ask again later.", "Not looking likely.", "Absolutely not.", "The editing gods say yes."];
        return interaction.reply({ content: `🎱 ${answers[Math.floor(Math.random() * answers.length)]}`, ephemeral: true });
      }
      case "coinflip":
        return interaction.reply({ content: Math.random() < 0.5 ? "Heads." : "Tails." });
      case "dice":
        return interaction.reply({ content: `🎲 You rolled **${1 + Math.floor(Math.random() * 6)}**.` });
      case "random": {
        const min = interaction.options.getInteger("min"), max = interaction.options.getInteger("max");
        if (max < min) return interaction.reply({ content: "Maximum must be greater than or equal to minimum.", ephemeral: true });
        return interaction.reply({ content: `🎲 **${Math.floor(Math.random() * (max - min + 1)) + min}**` });
      }
    }
  } catch (err) {
    console.error("Interaction error:", err);
    const message = "Something went wrong. Check Patrick's hosting logs; make sure he has the required Discord permissions.";
    if (interaction.isRepliable()) {
      if (interaction.deferred || interaction.replied) await interaction.followUp({ content: message, ephemeral: true }).catch(() => {});
      else await interaction.reply({ content: message, ephemeral: true }).catch(() => {});
    }
  }
});

client.on(Events.GuildMemberAdd, member => {
  log(member.guild, "Member joined", `${member.user.tag} (${member.id}) joined the server.`);
});
client.on(Events.GuildMemberRemove, member => {
  log(member.guild, "Member left", `${member.user.tag} (${member.id}) left the server.`);
});
client.on(Events.MessageDelete, message => {
  if (!message.guild || message.author?.bot) return;
  log(message.guild, "Message deleted", `**Channel:** ${message.channel}\n**Author:** ${message.author?.tag || "Unknown"}\n**Content:** ${(message.content || "Unavailable or not cached").slice(0, 1500)}`);
});
client.on(Events.MessageUpdate, (oldMessage, newMessage) => {
  if (!newMessage.guild || newMessage.author?.bot) return;
  if (oldMessage.partial || newMessage.partial || oldMessage.content === newMessage.content) return;
  log(newMessage.guild, "Message edited", `**Author:** ${newMessage.author.tag}\n**Channel:** ${newMessage.channel}\n**Before:** ${(oldMessage.content || "Empty").slice(0, 700)}\n**After:** ${(newMessage.content || "Empty").slice(0, 700)}`);
});
client.on(Events.GuildBanAdd, ban => {
  log(ban.guild, "Member banned", `${ban.user.tag} (${ban.user.id}) was banned. The audit log may contain the moderator and reason.`);
});
client.on(Events.GuildMemberUpdate, (oldMember, newMember) => {
  if (!oldMember.communicationDisabledUntilTimestamp && newMember.communicationDisabledUntilTimestamp) {
    log(newMember.guild, "Member timed out", `${newMember.user.tag} was timed out until <t:${Math.floor(newMember.communicationDisabledUntilTimestamp / 1000)}:F>.`);
  }
});
client.on(Events.Error, err => console.error("Discord client error:", err));
process.on("unhandledRejection", err => console.error("Unhandled rejection:", err));

client.login(TOKEN);
